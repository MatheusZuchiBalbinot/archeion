import { InvalidCredentialsError } from '../../domain/errors';
import { normalizeEmail } from '../../domain/users/email';
import { generateToken } from '../secureTokens';
import type { Clock } from '../shared/clock';
import type { PasswordHasher } from '../shared/passwordHasher';
import type { CompleteSignIn, SignedIn } from './completeSignIn';
import type { AccountRepository } from './ports';

export type SignInWithPasswordDependencies = {
	readonly accounts: Pick<AccountRepository, 'findByEmail'>;
	readonly passwords: PasswordHasher;
	readonly completeSignIn: CompleteSignIn;
	readonly clock: Clock;
};

export type SignInWithPasswordInput = {
	readonly email: string;
	readonly password: string;
	readonly requestId: string;
};

export type SignInWithPassword = (input: SignInWithPasswordInput) => Promise<SignedIn>;

/**
 * Checks the email and the password and opens a session. An unknown address, one still waiting for
 * its confirmation, the shared demonstration and a wrong password all fail alike, and all after an
 * Argon2 check of the same cost, so neither the answer nor its timing tells which.
 */
export function buildSignInWithPassword(dependencies: SignInWithPasswordDependencies): SignInWithPassword {
	const { accounts, passwords, completeSignIn, clock } = dependencies;
	// A hash of nothing anyone knows, checked when there is no account's hash to check.
	const decoyHash = passwords.hash(generateToken());

	return async function signInWithPassword(input: SignInWithPasswordInput): Promise<SignedIn> {
		const account = await accounts.findByEmail(normalizeEmail(input.email));
		const passwordHash = account?.passwordHash ?? (await decoyHash);
		const isPasswordRight = await passwords.verify(passwordHash, input.password);
		const canSignIn = account !== null && account.passwordHash !== null && isPasswordRight;

		if (!canSignIn) {
			throw new InvalidCredentialsError('Wrong email or password');
		}

		return completeSignIn({ user: account.user, authenticatedAt: clock(), requestId: input.requestId });
	};
}
