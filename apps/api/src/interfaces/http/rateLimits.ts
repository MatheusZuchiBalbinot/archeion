import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance, FastifyRequest } from 'fastify';

import { hashToken } from '../../application/secureTokens';
import { SharePasswordInvalidError } from '../../domain/errors';
import type { ClientAddressOf } from './clientAddress';
import { TooManyPasswordTriesError } from './httpErrors';

// Runs a use case that checks a link's password, under the limit of wrong passwords.
export type LinkPasswordGuard = <T>(request: FastifyRequest, linkToken: string, work: () => Promise<T>) => Promise<T>;

// Every limiter of the API, by name. A route opts in with `config: { rateLimit: RATE_LIMITS.x }`.
// The counters live in memory: there is a single API instance, and the store keeps
// a bounded number of keys. "Per IP" is the client's address as `clientAddressOf` reads it.
export const RATE_LIMITS = {
	// Generous for a person dropping a folder of files, tight for a script.
	startUpload: { max: 60, timeWindow: '1 minute' },
	// Each download link costs transfer out of the account.
	download: { max: 120, timeWindow: '1 minute' },
	createShareLink: { max: 30, timeWindow: '1 minute' },
	createUploadLink: { max: 30, timeWindow: '1 minute' },
	createAlbumLink: { max: 30, timeWindow: '1 minute' },
	// Each callback costs a call to the identity provider's token endpoint, whose quota every person
	// signing in shares: a few sign-ins a minute per address, not a script's.
	signIn: { max: 30, timeWindow: '1 minute' },
	// Sending through an upload link: public and keyed by IP, like the share links; a folder of
	// photos fits, a script filling the owner's space does not.
	publicUpload: { max: 60, timeWindow: '1 minute' },
	// Public and keyed by IP: what makes trying tokens one after another pointless.
	publicShare: { max: 30, timeWindow: '1 minute' },
	// Opening a shared file, password included: few tries a minute per IP, on top of Argon2's own
	// cost, make guessing a link's password impractical.
	shareAccess: { max: 10, timeWindow: '1 minute' },
	// Every turn is paid to the model provider: a conversation's pace, not a script's.
	assistant: { max: 12, timeWindow: '1 minute' },
	// A summary is a paid call too, of a whole file's text: a few a minute, read one by one.
	summary: { max: 6, timeWindow: '1 minute' },
	// Each call writes the sample drive, a few hundred kilobytes, into storage: once is the point.
	samples: { max: 3, timeWindow: '1 hour' },
	// Planning a rewind reads the folder's whole history: a person trying moments, not a script.
	rewindPlan: { max: 30, timeWindow: '1 minute' },
	// Applying one queues work for the worker, one at a time per owner.
	rewind: { max: 6, timeWindow: '1 minute' },
	// A broken screen reports once; a loop or a script cannot fill the logs.
	clientErrors: { max: 10, timeWindow: '1 minute' },
} as const;

// Wrong passwords of any public link (shared file, upload, album), per IP. Only wrong ones count, so
// sending many files through a link with a password never uses them up; past the limit even the
// right password waits, or guessing would go on unhindered.
const WRONG_LINK_PASSWORDS = { max: 10, timeWindow: '1 minute' } as const;
// And per link, whatever the address: many addresses guessing one link's password get no further
// than one would in an hour.
const WRONG_PASSWORDS_PER_LINK = { max: 20, timeWindow: '1 hour' } as const;

type RequestKey = (request: FastifyRequest) => string;

// One count of wrong passwords, by key, with the tries still running: each may yet turn out wrong,
// so it holds one of the tries left until it ends. Without it, tries sent at once would all pass the
// check before any is counted.
type TriesCounter = {
	readonly isHeldBack: (request: FastifyRequest) => Promise<boolean>;
	readonly start: (request: FastifyRequest) => void;
	readonly end: (request: FastifyRequest) => void;
	readonly countWrong: (request: FastifyRequest) => Promise<unknown>;
};

type TriesWindow = { readonly max: number; readonly timeWindow: string };

/**
 * Registers the limiter without applying it anywhere by default. It runs as a preHandler, after
 * the session hook, so a signed-in person is counted by id and anyone else by address. Returns the
 * guard every route that checks a link's password goes through, one count for all of them.
 */
export async function registerRateLimits(app: FastifyInstance, clientAddressOf: ClientAddressOf): Promise<LinkPasswordGuard> {
	await app.register(rateLimit, { global: false, hook: 'preHandler', keyGenerator: rateLimitKeyOf });

	const linkTokens = new WeakMap<FastifyRequest, string>();
	const counters = [createTriesCounter(app, WRONG_LINK_PASSWORDS, passwordKeyOf), createTriesCounter(app, WRONG_PASSWORDS_PER_LINK, linkKeyOf)];

	return async function guardLinkPassword<T>(request: FastifyRequest, linkToken: string, work: () => Promise<T>): Promise<T> {
		linkTokens.set(request, linkToken);

		const heldBack = await Promise.all(counters.map((counter) => counter.isHeldBack(request)));

		if (heldBack.includes(true)) {
			throw new TooManyPasswordTriesError('Too many wrong passwords from this address or for this link');
		}

		counters.forEach((counter) => counter.start(request));

		try {
			return await work();
		} catch (error) {
			if (error instanceof SharePasswordInvalidError) {
				await Promise.all(counters.map((counter) => counter.countWrong(request)));
			}

			throw error;
		} finally {
			counters.forEach((counter) => counter.end(request));
		}
	};

	function passwordKeyOf(request: FastifyRequest): string {
		return `link-password:${clientAddressOf(request)}`;
	}

	// The token's digest, not the token: the counter's keys never hold a link's secret.
	function linkKeyOf(request: FastifyRequest): string {
		return `link-password-link:${hashToken(linkTokens.get(request) ?? '')}`;
	}

	function rateLimitKeyOf(request: FastifyRequest): string {
		return request.currentUser === null ? `ip:${clientAddressOf(request)}` : `user:${request.currentUser.id}`;
	}
}

function createTriesCounter(app: FastifyInstance, window: TriesWindow, keyOf: RequestKey): TriesCounter {
	const check = app.createRateLimit({ ...window, keyGenerator: keyOf });
	const running = new Map<string, number>();

	async function isHeldBack(request: FastifyRequest): Promise<boolean> {
		// Looked at without counting: a right password costs nothing. The limiter says `isAllowed` only
		// for a key on its allow list; anyone else is held back once the tries running take what is left.
		const allowance = await check(request, { increment: false });

		return !allowance.isAllowed && allowance.remaining <= (running.get(keyOf(request)) ?? 0);
	}

	function start(request: FastifyRequest): void {
		const key = keyOf(request);

		running.set(key, (running.get(key) ?? 0) + 1);
	}

	function end(request: FastifyRequest): void {
		const key = keyOf(request);
		const left = (running.get(key) ?? 1) - 1;

		if (left === 0) {
			running.delete(key);

			return;
		}

		running.set(key, left);
	}

	return { isHeldBack, start, end, countWrong: (request) => check(request) };
}
