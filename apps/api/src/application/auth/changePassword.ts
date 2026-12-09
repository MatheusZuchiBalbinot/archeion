import { ACCOUNT_LINK_PURPOSE, DOMAIN_EVENT_TYPE, type Language } from '@archeion/shared';

import type { User } from '../../domain/users/user';
import type { Clock } from '../shared/clock';
import { hashToken } from '../shared/secureTokens';
import type { Transact } from '../shared/transact';
import type { AccountTrail } from './authPorts';
import { refuseWeakPassword } from './refuseWeakPassword';
import { verifyAccountPassword, type PasswordCheck } from './verifyAccountPassword';

export type ChangePasswordDependencies = PasswordCheck & {
	readonly transact: Transact<AccountTrail>;
	readonly clock: Clock;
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
 * The current one typed first. Every other session ends, as anyone who knew the old password may have one open; this
 * one stays, as a fresh sign-in. An earlier reset link stops working, and the address hears of the change.
 */
export function buildChangePassword(dependencies: ChangePasswordDependencies): ChangePassword {
	const { passwords, transact, clock } = dependencies;

	return async function changePassword(input: ChangePasswordInput): Promise<void> {
		const userId = input.user.id;

		await verifyAccountPassword(dependencies, userId, input.currentPassword);
		refuseWeakPassword(input.newPassword, input.user.email);

		const passwordHash = await passwords.hash(input.newPassword);
		const currentTokenHash = hashToken(input.sessionToken);

		async function changeWithTrail({
			accounts,
			accountLinks,
			sessions,
			auditLog,
			events,
		}: AccountTrail): Promise<void> {
			await accounts.setPassword(userId, passwordHash);
			await accountLinks.deleteForUser(userId, ACCOUNT_LINK_PURPOSE.reset_password);
			await sessions.revokeOthersForUser(userId, currentTokenHash);
			await sessions.markAuthenticated(currentTokenHash, clock());
			await auditLog.record({ actorId: userId, action: 'password_changed', requestId: input.requestId });
			await events.publish({ type: DOMAIN_EVENT_TYPE.password_changed, ownerId: userId, language: input.language });
		}

		await transact(userId, changeWithTrail);
	};
}
