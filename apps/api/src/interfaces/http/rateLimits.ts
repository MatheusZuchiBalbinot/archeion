import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance, FastifyRequest } from 'fastify';

import { hashToken } from '../../application/shared/secureTokens';
import { InvalidCredentialsError, LinkPasswordInvalidError } from '../../domain/errors';
import { limitedAddressOf, type ClientAddressOf } from './clientAddress';
import { TooManyPasswordTriesError } from './httpErrors';

// By the key's digest and a fixed window, shared by every API instance, unlike the limiters below, so adding one never
// multiplies the tries.
export type FailedTriesStore = {
	count(keyHash: string, windowSeconds: number): Promise<number>;
	add(keyHash: string, windowSeconds: number): Promise<number>;
	clear(keyHash: string): Promise<void>;
};

export type PasswordTriesServices = {
	readonly failedPasswordTries: FailedTriesStore;
};

export type LinkPasswordGuard = <T>(request: FastifyRequest, linkToken: string, work: () => Promise<T>) => Promise<T>;

// Given the account's address as it is stored.
export type AccountPasswordGuard = <T>(request: FastifyRequest, email: string, work: () => Promise<T>) => Promise<T>;

export type PasswordGuards = {
	readonly guardLinkPassword: LinkPasswordGuard;
	readonly guardAccountPassword: AccountPasswordGuard;
	// After a new password chosen through the email, which only the inbox's owner could open, the wrong passwords someone
	// else typed no longer keep the account shut.
	readonly forgetAccountTries: (request: FastifyRequest, email: string) => Promise<void>;
};

// A route opts in with `config: { rateLimit: RATE_LIMITS.x }`. In memory, per instance: they hold back cost, and a
// second instance letting a few more through is fine. "Per IP" is the address `clientAddressOf` reads.
export const RATE_LIMITS = {
	// Generous for a person dropping a folder of files, tight for a script.
	startUpload: { max: 60, timeWindow: '1 minute' },
	// Saving from the editor: a person pressing save now and then, never a folder at once.
	startFileUpload: { max: 30, timeWindow: '1 minute' },
	// Each download link costs transfer out of the account.
	download: { max: 120, timeWindow: '1 minute' },
	// A grid of photos asks one link per thumbnail as it scrolls. Each still costs the transfer of the original, until
	// there are resized copies.
	imageLink: { max: 600, timeWindow: '1 minute' },
	// The same cost, for looking at a file in the trash before restoring it.
	trashDownload: { max: 120, timeWindow: '1 minute' },
	createShareLink: { max: 30, timeWindow: '1 minute' },
	createUploadLink: { max: 30, timeWindow: '1 minute' },
	createAlbumLink: { max: 30, timeWindow: '1 minute' },
	createFolderLink: { max: 30, timeWindow: '1 minute' },
	// Each try costs an Argon2 check, on purpose. The wrong passwords count apart, in the account guard.
	signIn: { max: 30, timeWindow: '1 minute' },
	// Confirming the password before an action that cannot be undone, the same cost.
	accountPassword: { max: 10, timeWindow: '1 minute' },
	// Each sends an email. Each address also takes few emails an hour, whoever asks (`capEmailsPerAddress`).
	accountEmail: { max: 5, timeWindow: '10 minutes' },
	// A token is long enough that trying them is pointless; this keeps a script from filling the logs.
	accountLink: { max: 20, timeWindow: '1 minute' },
	// Each start writes a session and a line of the trail.
	demoStart: { max: 10, timeWindow: '1 minute' },
	// Public and keyed by IP: a folder of photos fits, a script filling the owner's space does not.
	publicUpload: { max: 60, timeWindow: '1 minute' },
	// Public and keyed by IP: what makes trying tokens one after another pointless.
	publicShare: { max: 30, timeWindow: '1 minute' },
	// Few tries a minute per IP, on top of Argon2's cost, make guessing a link's password impractical.
	shareAccess: { max: 10, timeWindow: '1 minute' },
	// Public and keyed by IP: a person opening folder after folder, not a script walking the owner's tree.
	folderLinkBrowse: { max: 60, timeWindow: '1 minute' },
	// Each file handed out of a shared folder costs its transfer out of the owner's account.
	folderLinkDownload: { max: 60, timeWindow: '1 minute' },
	// The wrong passwords count in the link's guard; this keeps the right ones at a page's pace.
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
	// Goes through the whole drive at each opening: a tab left refreshing or a script would take the database from
	// everyone else.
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

// Of any public link, per IP. Only wrong ones count, so sending many files through a link with a password never uses
// them up; past the limit even the right password waits, or guessing would go on.
const WRONG_LINK_PASSWORDS: TriesRule = {
	max: 10,
	windowSeconds: 60,
	refusal: 'Too many wrong passwords from this address',
};
// Many addresses guessing one link's password get no further than one would in an hour.
const WRONG_PASSWORDS_PER_LINK: TriesRule = {
	max: 20,
	windowSeconds: 3600,
	refusal: 'Too many wrong passwords for this link',
};

// A script trying one password on many accounts stops here.
const WRONG_SIGN_INS_PER_ADDRESS: TriesRule = {
	max: 30,
	windowSeconds: 900,
	refusal: 'Too many wrong passwords from this address',
};
// Guessing from one place stops here, and the person's own network is never shut out by someone typing from another.
const WRONG_SIGN_INS_PER_ACCOUNT_AND_ADDRESS: TriesRule = {
	max: 10,
	windowSeconds: 900,
	refusal: 'Too many wrong passwords for this account',
};
// A guess spread over many addresses gets this far an hour, which a password of twelve characters outlasts. A new
// password through the email clears it.
const WRONG_SIGN_INS_PER_ACCOUNT: TriesRule = {
	max: 100,
	windowSeconds: 3600,
	refusal: 'Too many wrong passwords for this account',
};

type TriesRule = { readonly max: number; readonly windowSeconds: number; readonly refusal: string };

// Each try still running holds one of the tries left until it ends: without it, tries sent at once would all pass the
// check before any is counted.
type TriesCounter = {
	readonly rule: TriesRule;
	// False when none is left.
	readonly reserve: (key: string) => Promise<boolean>;
	// A try that ends with no wrong password.
	readonly end: (key: string) => void;
	// A try that ends with a wrong password: counted in the store, then ended.
	readonly endWrong: (key: string) => Promise<void>;
	readonly forget: (key: string) => Promise<void>;
};

type CountedKey = { readonly counter: TriesCounter; readonly key: string };

type WrongPasswordTest = (error: unknown) => boolean;

// `step` once every step queued before it on the same key is done.
type InTurn = <T>(key: string, step: () => Promise<T>) => Promise<T>;

/**
 * Applied nowhere by default. A preHandler, after the session hook, so a signed-in person is counted by id and anyone
 * else by address. Returns the guards of every route that checks a password.
 */
export async function registerRateLimits(
	app: FastifyInstance,
	clientAddressOf: ClientAddressOf,
	failedTries: FailedTriesStore,
): Promise<PasswordGuards> {
	await app.register(rateLimit, { global: false, hook: 'preHandler', keyGenerator: rateLimitKeyOf });

	const perLinkAddress = createTriesCounter(failedTries, WRONG_LINK_PASSWORDS);
	const perLink = createTriesCounter(failedTries, WRONG_PASSWORDS_PER_LINK);
	const perSignInAddress = createTriesCounter(failedTries, WRONG_SIGN_INS_PER_ADDRESS);
	const perAccountAndAddress = createTriesCounter(failedTries, WRONG_SIGN_INS_PER_ACCOUNT_AND_ADDRESS);
	const perAccount = createTriesCounter(failedTries, WRONG_SIGN_INS_PER_ACCOUNT);

	return { guardLinkPassword, guardAccountPassword, forgetAccountTries };

	function guardLinkPassword<T>(request: FastifyRequest, linkToken: string, work: () => Promise<T>): Promise<T> {
		const address = limitedAddressOf(clientAddressOf(request));
		// The token's digest, not the token: the counter's keys never hold a link's secret.
		const counted: ReadonlyArray<CountedKey> = [
			{ counter: perLinkAddress, key: `link-password:${address}` },
			{ counter: perLink, key: `link-password-link:${hashToken(linkToken)}` },
		];

		return runCounted(counted, isWrongLinkPassword, work);
	}

	function guardAccountPassword<T>(request: FastifyRequest, email: string, work: () => Promise<T>): Promise<T> {
		return runCounted(accountKeysOf(request, email), isWrongAccountPassword, work);
	}

	async function forgetAccountTries(request: FastifyRequest, email: string): Promise<void> {
		const [, ...accountKeys] = accountKeysOf(request, email);

		await Promise.all(accountKeys.map(({ counter, key }) => counter.forget(key)));
	}

	function accountKeysOf(request: FastifyRequest, email: string): ReadonlyArray<CountedKey> {
		const address = limitedAddressOf(clientAddressOf(request));

		return [
			{ counter: perSignInAddress, key: `account-password:${address}` },
			{ counter: perAccountAndAddress, key: `account-password-pair:${email}:${address}` },
			{ counter: perAccount, key: `account-password-account:${email}` },
		];
	}

	function rateLimitKeyOf(request: FastifyRequest): string {
		return request.currentUser === null
			? `ip:${limitedAddressOf(clientAddressOf(request))}`
			: `user:${request.currentUser.id}`;
	}
}

// The first count with no try left refuses; a wrong password counts in all of them. The tries taken end with the work,
// whatever it did.
async function runCounted<T>(
	counted: ReadonlyArray<CountedKey>,
	isWrongPassword: WrongPasswordTest,
	work: () => Promise<T>,
): Promise<T> {
	const reserved: Array<CountedKey> = [];

	try {
		for (const entry of counted) {
			// One after the other: a count with no try left must not hold one of the next.
			const isReserved = await entry.counter.reserve(entry.key);

			if (!isReserved) {
				throw new TooManyPasswordTriesError(entry.counter.rule.refusal);
			}

			reserved.push(entry);
		}

		return await work();
	} catch (error) {
		if (isWrongPassword(error)) {
			// Taken out of `reserved`, so the tries counted wrong do not end a second time below.
			const countedWrong = reserved.splice(0);

			await Promise.all(countedWrong.map(({ counter, key }) => counter.endWrong(key)));
		}

		throw error;
	} finally {
		reserved.forEach(({ counter, key }) => counter.end(key));
	}
}

function isWrongLinkPassword(error: unknown): boolean {
	return error instanceof LinkPasswordInvalidError;
}

function isWrongAccountPassword(error: unknown): boolean {
	return error instanceof InvalidCredentialsError;
}

// One step at a time per key: reading the count is a trip to the database, and tries sent at once must not all read it
// first.
function createTurns(): InTurn {
	const turns = new Map<string, Promise<void>>();

	return async function inTurn<T>(key: string, step: () => Promise<T>): Promise<T> {
		const previous = turns.get(key) ?? Promise.resolve();
		const { promise: turn, resolve: release } = Promise.withResolvers<void>();
		const queued = previous.then(() => turn);

		turns.set(key, queued);
		await previous;

		try {
			return await step();
		} finally {
			release();

			if (turns.get(key) === queued) {
				turns.delete(key);
			}
		}
	};
}

function createTriesCounter(store: FailedTriesStore, rule: TriesRule): TriesCounter {
	const running = new Map<string, number>();
	const inTurn = createTurns();

	function reserve(key: string): Promise<boolean> {
		return inTurn(key, () => takeTry(key));
	}

	// In one turn: between the store counting a try and the try ending, a reservation would see it in both and hold back
	// one try too many.
	function endWrong(key: string): Promise<void> {
		return inTurn(key, async () => {
			try {
				await store.add(hashToken(key), rule.windowSeconds);
			} finally {
				end(key);
			}
		});
	}

	// A right password costs nothing. Held back once the tries running here take what the window has left.
	async function takeTry(key: string): Promise<boolean> {
		const tries = await store.count(hashToken(key), rule.windowSeconds);
		const isLeft = rule.max - tries > (running.get(key) ?? 0);

		if (isLeft) {
			running.set(key, (running.get(key) ?? 0) + 1);
		}

		return isLeft;
	}

	function end(key: string): void {
		const left = (running.get(key) ?? 1) - 1;

		if (left === 0) {
			running.delete(key);

			return;
		}

		running.set(key, left);
	}

	// The store sees only the digest: neither an address nor an email reaches the database.
	return {
		rule,
		reserve,
		end,
		endWrong,
		forget: (key) => store.clear(hashToken(key)),
	};
}
