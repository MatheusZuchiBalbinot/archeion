import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance, FastifyRequest } from 'fastify';

import { hashToken } from '../../application/secureTokens';
import { LinkPasswordInvalidError } from '../../domain/errors';
import { limitedAddressOf, type ClientAddressOf } from './clientAddress';
import { TooManyPasswordTriesError } from './httpErrors';

// Where the wrong link passwords are counted, by the digest of the key and a fixed window: shared
// by every API instance, unlike the limiters below, so adding one never multiplies the tries.
export type FailedTriesStore = {
	count(keyHash: string, windowSeconds: number): Promise<number>;
	add(keyHash: string, windowSeconds: number): Promise<void>;
};

export type PasswordTriesServices = {
	readonly failedPasswordTries: FailedTriesStore;
};

// Runs a use case that checks a link's password, under the limit of wrong passwords.
export type LinkPasswordGuard = <T>(request: FastifyRequest, linkToken: string, work: () => Promise<T>) => Promise<T>;

// Every limiter of the API, by name. A route opts in with `config: { rateLimit: RATE_LIMITS.x }`.
// These counters live in memory, one set per API instance: they hold back cost, and a second instance
// letting a few more through is fine. The wrong passwords, which hold back guessing, are not here. "Per IP" is the client's address as `clientAddressOf` reads it.
export const RATE_LIMITS = {
	// Generous for a person dropping a folder of files, tight for a script.
	startUpload: { max: 60, timeWindow: '1 minute' },
	// Saving from the editor: a person pressing save now and then, never a folder at once.
	startFileUpload: { max: 30, timeWindow: '1 minute' },
	// Each download link costs transfer out of the account.
	download: { max: 120, timeWindow: '1 minute' },
	// A grid of photos asks one link per thumbnail as it scrolls: a library skimmed, not a script
	// copying the drive out. Each one still costs the transfer of the original, until there are
	// resized copies.
	imageLink: { max: 600, timeWindow: '1 minute' },
	// The same cost, for looking at a file in the trash before restoring it.
	trashDownload: { max: 120, timeWindow: '1 minute' },
	createShareLink: { max: 30, timeWindow: '1 minute' },
	createUploadLink: { max: 30, timeWindow: '1 minute' },
	createAlbumLink: { max: 30, timeWindow: '1 minute' },
	createFolderLink: { max: 30, timeWindow: '1 minute' },
	// Each callback costs a call to the identity provider's token endpoint, whose quota every person
	// signing in shares: a few sign-ins a minute per address, not a script's.
	signIn: { max: 30, timeWindow: '1 minute' },
	// Opening the shared demonstration: each start writes a session and a line of the trail; a person
	// tries it a few times, not a script filling the table.
	demoStart: { max: 10, timeWindow: '1 minute' },
	// Sending through an upload link: public and keyed by IP, like the share links; a folder of
	// photos fits, a script filling the owner's space does not.
	publicUpload: { max: 60, timeWindow: '1 minute' },
	// Public and keyed by IP: what makes trying tokens one after another pointless.
	publicShare: { max: 30, timeWindow: '1 minute' },
	// Opening a shared file, password included: few tries a minute per IP, on top of Argon2's own
	// cost, make guessing a link's password impractical.
	shareAccess: { max: 10, timeWindow: '1 minute' },
	// Going through a shared folder, public and keyed by IP: a person opening folder after folder, not
	// a script walking the owner's tree.
	folderLinkBrowse: { max: 60, timeWindow: '1 minute' },
	// Each file handed out of a shared folder costs its transfer out of the owner's account.
	folderLinkDownload: { max: 60, timeWindow: '1 minute' },
	// Telling what a link behind a password holds: the wrong passwords count in the link's guard, and
	// this keeps the right ones at a page's pace.
	linkUnlock: { max: 30, timeWindow: '1 minute' },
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
	// Each copy takes space and storage work; a person copies a few things at a time.
	copy: { max: 30, timeWindow: '1 minute' },
	// The storage page goes through the whole drive at each opening: a person looks now and then,
	// a tab left refreshing or a script would take the database from everyone else.
	storageInsights: { max: 30, timeWindow: '1 minute' },
	// The details panel follows the selection, and a folder's details walk everything under it.
	nodeDetails: { max: 120, timeWindow: '1 minute' },
	// Each search inside the files' text ranks every match of the owner: a person typing, not a script.
	contentSearch: { max: 60, timeWindow: '1 minute' },
	// The names close to what was typed compare against every name of the owner.
	similarSearch: { max: 60, timeWindow: '1 minute' },
	// A broken screen reports once; a loop or a script cannot fill the logs.
	clientErrors: { max: 10, timeWindow: '1 minute' },
} as const;

// Wrong passwords of any public link (shared file, upload, album, folder), per IP. Only wrong ones count, so
// sending many files through a link with a password never uses them up; past the limit even the
// right password waits, or guessing would go on unhindered.
const WRONG_LINK_PASSWORDS = { max: 10, windowSeconds: 60 } as const;
// And per link, whatever the address: many addresses guessing one link's password get no further
// than one would in an hour.
const WRONG_PASSWORDS_PER_LINK = { max: 20, windowSeconds: 3600 } as const;

type RequestKey = (request: FastifyRequest) => string;

// One count of wrong passwords, by key, with the tries still running in this instance: each may yet
// turn out wrong, so it holds one of the tries left until it ends. Without it, tries sent at once would
// all pass the check before any is counted.
type TriesCounter = {
	// Takes one of the tries left for this request, or answers false when none is left.
	readonly reserve: (request: FastifyRequest) => Promise<boolean>;
	readonly end: (request: FastifyRequest) => void;
	readonly countWrong: (request: FastifyRequest) => Promise<unknown>;
};

type TriesWindow = { readonly max: number; readonly windowSeconds: number };

/**
 * Registers the limiter without applying it anywhere by default. It runs as a preHandler, after
 * the session hook, so a signed-in person is counted by id and anyone else by address. Returns the
 * guard every route that checks a link's password goes through, one count for all of them.
 */
export async function registerRateLimits(
	app: FastifyInstance,
	clientAddressOf: ClientAddressOf,
	failedTries: FailedTriesStore,
): Promise<LinkPasswordGuard> {
	await app.register(rateLimit, { global: false, hook: 'preHandler', keyGenerator: rateLimitKeyOf });

	const linkTokens = new WeakMap<FastifyRequest, string>();
	const perAddress = createTriesCounter(failedTries, WRONG_LINK_PASSWORDS, passwordKeyOf);
	const perLink = createTriesCounter(failedTries, WRONG_PASSWORDS_PER_LINK, linkKeyOf);
	const counters = [perAddress, perLink];

	return async function guardLinkPassword<T>(request: FastifyRequest, linkToken: string, work: () => Promise<T>): Promise<T> {
		linkTokens.set(request, linkToken);

		const isAddressReserved = await perAddress.reserve(request);

		if (!isAddressReserved) {
			throw new TooManyPasswordTriesError('Too many wrong passwords from this address');
		}

		const isLinkReserved = await perLink.reserve(request);

		if (!isLinkReserved) {
			perAddress.end(request);

			throw new TooManyPasswordTriesError('Too many wrong passwords for this link');
		}

		try {
			return await work();
		} catch (error) {
			if (error instanceof LinkPasswordInvalidError) {
				await Promise.all(counters.map((counter) => counter.countWrong(request)));
			}

			throw error;
		} finally {
			counters.forEach((counter) => counter.end(request));
		}
	};

	function passwordKeyOf(request: FastifyRequest): string {
		return `link-password:${limitedAddressOf(clientAddressOf(request))}`;
	}

	// The token's digest, not the token: the counter's keys never hold a link's secret.
	function linkKeyOf(request: FastifyRequest): string {
		return `link-password-link:${hashToken(linkTokens.get(request) ?? '')}`;
	}

	function rateLimitKeyOf(request: FastifyRequest): string {
		return request.currentUser === null ? `ip:${limitedAddressOf(clientAddressOf(request))}` : `user:${request.currentUser.id}`;
	}
}

function createTriesCounter(store: FailedTriesStore, window: TriesWindow, keyOf: RequestKey): TriesCounter {
	const running = new Map<string, number>();
	// One reservation at a time per key: reading the count is a trip to the database, and tries sent
	// at once must not all read it before any of them takes its place.
	const turns = new Map<string, Promise<void>>();

	// The store sees only the digest: an address never reaches the database.
	function storedKeyOf(request: FastifyRequest): string {
		return hashToken(keyOf(request));
	}

	async function reserve(request: FastifyRequest): Promise<boolean> {
		const key = keyOf(request);
		const previous = turns.get(key) ?? Promise.resolve();
		const { promise: turn, resolve: release } = Promise.withResolvers<void>();
		const queued = previous.then(() => turn);

		turns.set(key, queued);
		await previous;

		try {
			return await takeTry(request, key);
		} finally {
			release();

			if (turns.get(key) === queued) {
				turns.delete(key);
			}
		}
	}

	// Looked at without counting: a right password costs nothing. Held back once the tries running
	// here take what the window has left.
	async function takeTry(request: FastifyRequest, key: string): Promise<boolean> {
		const tries = await store.count(storedKeyOf(request), window.windowSeconds);
		const isLeft = window.max - tries > (running.get(key) ?? 0);

		if (isLeft) {
			running.set(key, (running.get(key) ?? 0) + 1);
		}

		return isLeft;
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

	return { reserve, end, countWrong: (request) => store.add(storedKeyOf(request), window.windowSeconds) };
}
