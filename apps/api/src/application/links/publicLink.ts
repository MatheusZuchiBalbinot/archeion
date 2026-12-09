import { LinkPasswordInvalidError, NotFoundError } from '../../domain/errors';
import type { PasswordHasher } from '../shared/passwordHasher';
import { generateToken, hashToken } from '../shared/secureTokens';

// The token is shown once; its hash is the only form kept.
export type LinkSecrets = {
	readonly token: string;
	readonly tokenHash: string;
	readonly passwordHash: string | null;
};

// Null for whatever keeps it from working.
export type FindLinkByTokenHash<TLink> = (tokenHash: string) => Promise<TLink | null>;

export type PasswordGuardedLink = {
	readonly passwordHash: string | null;
};

export type OpenPublicLinkInput<TLink extends PasswordGuardedLink> = {
	readonly find: FindLinkByTokenHash<TLink>;
	readonly passwords: PasswordHasher;
	readonly token: string;
	readonly password: string | null;
};

/** Called before any lock: Argon2 is slow on purpose, and a lock need not wait for it. */
export async function createLinkSecrets(passwords: PasswordHasher, password: string | null): Promise<LinkSecrets> {
	const token = generateToken();
	const passwordHash = password === null ? null : await passwords.hash(password);

	return { token, tokenHash: hashToken(token), passwordHash };
}

/**
 * Expired, revoked, used up, its item in the trash or made up: the same NotFoundError, so a token tells nothing about
 * why it does not work.
 */
export async function findPublicLink<TLink>(find: FindLinkByTokenHash<TLink>, token: string): Promise<TLink> {
	const link = await find(hashToken(token));

	if (link === null) {
		throw new NotFoundError('Link not found');
	}

	return link;
}

/** Every step that tells or hands out what a link holds goes through here. */
export async function openPublicLink<TLink extends PasswordGuardedLink>(
	input: OpenPublicLinkInput<TLink>,
): Promise<TLink> {
	const link = await findPublicLink(input.find, input.token);

	await checkLinkPassword(input.passwords, link.passwordHash, input.password);

	return link;
}

// Until the right password, a link's page says only that it asks for one.
export function requiresPassword(link: PasswordGuardedLink): boolean {
	return link.passwordHash !== null;
}

/**
 * A wrong or missing password is the one failure the public routes tell apart from "not found", and the one they count
 * against the address.
 */
export async function checkLinkPassword(
	passwords: PasswordHasher,
	passwordHash: string | null,
	password: string | null,
): Promise<void> {
	if (passwordHash === null) {
		return;
	}

	const isRight = password !== null && (await passwords.verify(passwordHash, password));

	if (!isRight) {
		throw new LinkPasswordInvalidError('The password is not right');
	}
}
