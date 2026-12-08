import { ACCOUNT_LINK_PURPOSE, type Language } from '@archeion/shared';

import { ACCOUNT_EMAIL_KIND } from '../../constants/archeion';
import type { User } from '../../domain/users/user';
import { hashToken } from '../secureTokens';
import type { Clock } from '../shared/clock';
import type { FailureLog } from '../shared/failureLog';
import type { Transact } from '../shared/transact';
import type { AccountMailer } from './accountMailer';
import type { AccountTrail } from './ports';
import { refuseWeakPassword } from './refuseWeakPassword';
import { sendInBackground } from './sendInBackground';
import { verifyAccountPassword, type PasswordCheck } from './verifyAccountPassword';

export type ChangePasswordDependencies = PasswordCheck & {
	readonly transact: Transact<AccountTrail>;
	readonly clock: Clock;
	readonly mailer: AccountMailer;
	readonly failureLog: FailureLog;
};

export type ChangePasswordInput = {
	readonly user: User;
	readonly sessionToken: string;
	readonly currentPassword: string;
	readonly newPassword: string;
	readonly language: Language;
	readonly requestId: string;
};

export type ChangePassword = (input: ChangePasswordInput) => Promise<void>;

/**
 * A new password, the current one typed first. Every other session ends, as anyone who knew the old
 * password may have one open; this one stays, counted as a fresh sign-in. A link to choose a new
 * password sent before stops working, and the address hears of the change: a session someone else
 * left open is enough to make it.
 */
export function buildChangePassword(dependencies: ChangePasswordDependencies): ChangePassword {
	const { passwords, transact, clock, mailer, failureLog } = dependencies;

	return async function changePassword(input: ChangePasswordInput): Promise<void> {
		const userId = input.user.id;

		await verifyAccountPassword(dependencies, userId, input.currentPassword);
		refuseWeakPassword(input.newPassword, input.user.email);

		const passwordHash = await passwords.hash(input.newPassword);
		const currentTokenHash = hashToken(input.sessionToken);

		async function changeWithTrail({ accounts, accountLinks, sessions, auditLog }: AccountTrail): Promise<void> {
			await accounts.setPassword(userId, passwordHash);
			await accountLinks.deleteForUser(userId, ACCOUNT_LINK_PURPOSE.reset_password);
			await sessions.revokeOthersForUser(userId, currentTokenHash);
			await sessions.markAuthenticated(currentTokenHash, clock());
			await auditLog.record({ actorId: userId, action: 'password_changed', requestId: input.requestId });
		}

		await transact(userId, changeWithTrail);
		sendInBackground(mailer, failureLog, { kind: ACCOUNT_EMAIL_KIND.password_changed, to: input.user.email, language: input.language });
	};
}
