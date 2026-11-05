import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance, FastifyRequest } from 'fastify';

import { SharePasswordInvalidError } from '../../domain/errors';
import { TooManyPasswordTriesError } from './httpErrors';

// Runs a use case that checks a link's password, under the limit of wrong passwords.
export type LinkPasswordGuard = <T>(request: FastifyRequest, work: () => Promise<T>) => Promise<T>;

// Every limiter of the API, by name. A route opts in with `config: { rateLimit: RATE_LIMITS.x }`.
// The counters live in memory: there is a single API instance, and the store keeps
// a bounded number of keys.
export const RATE_LIMITS = {
	// Generous for a person dropping a folder of files, tight for a script.
	startUpload: { max: 60, timeWindow: '1 minute' },
	// Each download link costs transfer out of the account.
	download: { max: 120, timeWindow: '1 minute' },
	createShareLink: { max: 30, timeWindow: '1 minute' },
	createUploadLink: { max: 30, timeWindow: '1 minute' },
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
	// A broken screen reports once; a loop or a script cannot fill the logs.
	clientErrors: { max: 10, timeWindow: '1 minute' },
} as const;

// Wrong passwords of any public link (shared file, upload, album), per IP. Only wrong ones count, so
// sending many files through a link with a password never uses them up; past the limit even the
// right password waits, or guessing would go on unhindered.
const WRONG_LINK_PASSWORDS = { max: 10, timeWindow: '1 minute' } as const;

/**
 * Registers the limiter without applying it anywhere by default. It runs as a preHandler, after
 * the session hook, so a signed-in person is counted by id and anyone else by IP. Returns the guard
 * every route that checks a link's password goes through, one count for all of them.
 */
export async function registerRateLimits(app: FastifyInstance): Promise<LinkPasswordGuard> {
	await app.register(rateLimit, { global: false, hook: 'preHandler', keyGenerator: rateLimitKeyOf });

	const wrongPasswords = app.createRateLimit({ ...WRONG_LINK_PASSWORDS, keyGenerator: (request) => `link-password:${request.ip}` });

	return async function guardLinkPassword<T>(request: FastifyRequest, work: () => Promise<T>): Promise<T> {
		// Looked at without counting: a right password costs nothing. The limiter says `isAllowed` only
		// for a key on its allow list; anyone else is held back once no try is left.
		const allowance = await wrongPasswords(request, { increment: false });
		const isHeldBack = !allowance.isAllowed && allowance.remaining === 0;

		if (isHeldBack) {
			throw new TooManyPasswordTriesError('Too many wrong passwords from this address');
		}

		try {
			return await work();
		} catch (error) {
			if (error instanceof SharePasswordInvalidError) {
				await wrongPasswords(request);
			}

			throw error;
		}
	};
}

function rateLimitKeyOf(request: FastifyRequest): string {
	return request.currentUser === null ? `ip:${request.ip}` : `user:${request.currentUser.id}`;
}
