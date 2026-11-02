import { SharePasswordInvalidError } from '../../domain/errors';
import { generateToken, hashToken } from '../secureTokens';
import type { PasswordHasher } from './passwordHasher';

// What a new public link is made of: the token, shown once; its hash, the only form kept; and the
// password's hash, when the link asks for one.
export type LinkSecrets = {
	readonly token: string;
	readonly tokenHash: string;
	readonly passwordHash: string | null;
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
		throw new SharePasswordInvalidError('The password is not right');
	}
}
