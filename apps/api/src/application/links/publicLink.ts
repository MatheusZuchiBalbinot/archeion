import { LinkPasswordInvalidError, NotFoundError } from '../../domain/errors';
import { generateToken, hashToken } from '../secureTokens';
import type { PasswordHasher } from '../shared/passwordHasher';

// What a new public link is made of: the token, shown once; its hash, the only form kept; and the
// password's hash, when the link asks for one.
export type LinkSecrets = {
	readonly token: string;
	readonly tokenHash: string;
	readonly passwordHash: string | null;
};

// The working link of a kind behind a token's hash; null for whatever keeps it from working.
export type FindLinkByTokenHash<TLink> = (tokenHash: string) => Promise<TLink | null>;

// What every kind of link tells of itself to be opened: the hash of its password, if it has one.
export type PasswordGuardedLink = {
	readonly passwordHash: string | null;
};

export type OpenPublicLinkInput<TLink extends PasswordGuardedLink> = {
	readonly find: FindLinkByTokenHash<TLink>;
	readonly passwords: PasswordHasher;
	readonly token: string;
	readonly password: string | null;
};

/**
 * The secrets of a new public link, whatever it opens: a file, a folder to send files into, an
 * album. Called before any lock: Argon2 is slow on purpose, and a lock need not wait for it.
 */
export async function createLinkSecrets(passwords: PasswordHasher, password: string | null): Promise<LinkSecrets> {
	const token = generateToken();
	const passwordHash = password === null ? null : await passwords.hash(password);

	return { token, tokenHash: hashToken(token), passwordHash };
}

/**
 * The link behind a token, of any kind. Expired, revoked, used up, its item in the trash or made up
 * are the same NotFoundError: a token tells nothing about why it does not work.
 */
export async function findPublicLink<TLink>(find: FindLinkByTokenHash<TLink>, token: string): Promise<TLink> {
	const link = await find(hashToken(token));

	if (link === null) {
		throw new NotFoundError('Link not found');
	}

	return link;
}

/**
 * The link behind a token, let through only with its password when it has one: what every step
 * that tells or hands out what a link holds goes through.
 */
export async function openPublicLink<TLink extends PasswordGuardedLink>(input: OpenPublicLinkInput<TLink>): Promise<TLink> {
	const link = await findPublicLink(input.find, input.token);

	await checkLinkPassword(input.passwords, link.passwordHash, input.password);

	return link;
}

// Behind a password, a link's page says only that, until the right password tells what it holds.
export function requiresPassword(link: PasswordGuardedLink): boolean {
	return link.passwordHash !== null;
}

/**
 * Lets through a link without a password, or the right password of one that has it. A wrong or
 * missing password is the one failure the public routes tell apart from "not found", and the one
 * they count against the address.
 */
export async function checkLinkPassword(passwords: PasswordHasher, passwordHash: string | null, password: string | null): Promise<void> {
	if (passwordHash === null) {
		return;
	}

	const isRight = password !== null && (await passwords.verify(passwordHash, password));

	if (!isRight) {
		throw new LinkPasswordInvalidError('The password is not right');
	}
}
