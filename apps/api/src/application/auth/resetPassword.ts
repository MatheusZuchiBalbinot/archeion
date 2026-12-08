import { ACCOUNT_LINK_PURPOSE, type Language } from '@archeion/shared';

import { ACCOUNT_EMAIL_KIND } from '../../constants/archeion';
import { AccountLinkInvalidError } from '../../domain/errors';
import { hashToken } from '../secureTokens';
import type { FailureLog } from '../shared/failureLog';
import type { PasswordHasher } from '../shared/passwordHasher';
import type { Atomically } from '../shared/transact';
import type { AccountMailer } from './accountMailer';
import type { AccountTrail } from './ports';
import { refuseWeakPassword } from './refuseWeakPassword';
import { sendInBackground } from './sendInBackground';

export type ResetPasswordDependencies = {
	readonly atomically: Atomically<AccountTrail>;
	readonly passwords: PasswordHasher;
	readonly mailer: AccountMailer;
	readonly failureLog: FailureLog;
};

export type ResetPasswordInput = {
	readonly token: string;
	readonly password: string;
	readonly language: Language;
	readonly requestId: string;
};

// The account's address, whose count of wrong sign-ins starts over with the new password.
export type PasswordReset = {
	readonly email: string;
};

export type ResetPassword = (input: ResetPasswordInput) => Promise<PasswordReset>;

/**
 * Sets the password through the emailed link. Every session of the account ends, since whoever
 * asked for the link may be locking someone out who knew the old one; the link and any other of
 * its kind stop working, and the address hears of the change. A password the rule refuses leaves
 * the link as it was, to try another.
 */
export function buildResetPassword(dependencies: ResetPasswordDependencies): ResetPassword {
	const { atomically, passwords, mailer, failureLog } = dependencies;

	return async function resetPassword(input: ResetPasswordInput): Promise<PasswordReset> {
		async function resetWithTrail({ accounts, accountLinks, sessions, auditLog }: AccountTrail): Promise<PasswordReset> {
			const link = await accountLinks.use(ACCOUNT_LINK_PURPOSE.reset_password, hashToken(input.token));
			const account = link === null ? null : await accounts.findById(link.userId);

			if (account === null) {
				throw new AccountLinkInvalidError('No password link with this token');
			}

			const userId = account.user.id;

			refuseWeakPassword(input.password, account.user.email);
			await accounts.setPassword(userId, await passwords.hash(input.password));
			await accountLinks.deleteForUser(userId, ACCOUNT_LINK_PURPOSE.reset_password);
			// The inbox is proven: an address still waiting is confirmed, and its sign-up links go.
			await accountLinks.deleteForUser(userId, ACCOUNT_LINK_PURPOSE.confirm_email);
			await sessions.revokeAllForUser(userId);

			if (!account.isEmailVerified) {
				await auditLog.record({ actorId: userId, action: 'account_created', requestId: input.requestId });
			}

			await auditLog.record({ actorId: userId, action: 'password_reset', requestId: input.requestId });

			return { email: account.user.email };
		}

		const reset = await atomically(resetWithTrail);

		sendInBackground(mailer, failureLog, { kind: ACCOUNT_EMAIL_KIND.password_changed, to: reset.email, language: input.language });

		return reset;
	};
}
