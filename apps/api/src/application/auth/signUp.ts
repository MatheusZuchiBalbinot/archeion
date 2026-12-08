import { ACCOUNT_LINK_PURPOSE, type Language, type UserId } from '@archeion/shared';

import { ACCOUNT_EMAIL_KIND, ACCOUNT_LINK_LIFETIME_SECONDS } from '../../constants/archeion';
import { normalizeEmail } from '../../domain/users/email';
import { generateToken, hashToken } from '../secureTokens';
import type { FailureLog } from '../shared/failureLog';
import type { PasswordHasher } from '../shared/passwordHasher';
import type { AccountMailer } from './accountMailer';
import type { AccountLinks, AccountRepository } from './ports';
import { refuseWeakPassword } from './refuseWeakPassword';
import { sendInBackground } from './sendInBackground';

export type SignUpDependencies = {
	readonly accounts: AccountRepository;
	readonly accountLinks: AccountLinks;
	readonly passwords: PasswordHasher;
	readonly mailer: AccountMailer;
	readonly failureLog: FailureLog;
};

export type SignUpInput = {
	readonly email: string;
	readonly password: string;
	readonly language: Language;
};

export type SignUp = (input: SignUpInput) => Promise<void>;

type Confirmation = {
	readonly userId: UserId;
	readonly email: string;
	readonly passwordHash: string;
	readonly language: Language;
};

/**
 * Starts an account. The answer is the same whatever the address: a new one, or one waiting for its
 * confirmation, gets a link to confirm it; one with an account already gets a word saying so, and
 * the way to sign in or choose a new password. The password chosen here waits inside the link, and
 * the account takes it only when the address is confirmed: whoever signs up with an address that is
 * not theirs never sets the password of the account its owner will confirm.
 */
export function buildSignUp(dependencies: SignUpDependencies): SignUp {
	const { accounts, accountLinks, passwords, mailer, failureLog } = dependencies;

	return async function signUp(input: SignUpInput): Promise<void> {
		const email = normalizeEmail(input.email);

		refuseWeakPassword(input.password, email);

		// Before anything about the address is known: the slow part takes the same time either way.
		const passwordHash = await passwords.hash(input.password);
		const createdId = await accounts.createUnconfirmed(email);

		if (createdId !== null) {
			await sendConfirmation({ userId: createdId, email, passwordHash, language: input.language });

			return;
		}

		const existing = await accounts.findByEmail(email);

		// Deleted in the meantime: nothing to tell, and the address is free for the next try.
		if (existing === null) {
			return;
		}

		if (!existing.isEmailVerified) {
			await sendConfirmation({ userId: existing.user.id, email, passwordHash, language: input.language });

			return;
		}

		sendInBackground(mailer, failureLog, { kind: ACCOUNT_EMAIL_KIND.address_in_use, to: email, language: input.language });
	};

	// Earlier confirmations of the address keep working: each sets the password it was sent with.
	async function sendConfirmation(confirmation: Confirmation): Promise<void> {
		const token = generateToken();
		const link = {
			userId: confirmation.userId,
			purpose: ACCOUNT_LINK_PURPOSE.confirm_email,
			tokenHash: hashToken(token),
			lifetimeSeconds: ACCOUNT_LINK_LIFETIME_SECONDS.confirm_email,
			passwordHash: confirmation.passwordHash,
			newEmail: null,
		};

		await accountLinks.create(link);
		sendInBackground(mailer, failureLog, { kind: ACCOUNT_EMAIL_KIND.confirm_email, to: confirmation.email, language: confirmation.language, token });
	}
}
