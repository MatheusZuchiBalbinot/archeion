import { ACCOUNT_LINK_PURPOSE, DOMAIN_EVENT_TYPE, type Language, type UserId } from '@archeion/shared';

import { AccountLinkInvalidError } from '../../domain/errors';
import { hashToken } from '../secureTokens';
import type { Atomically } from '../shared/transact';
import type { AccountTrail, SessionRepository } from './ports';

export type ConfirmEmailChangeDependencies = {
	readonly atomically: Atomically<AccountTrail>;
};

export type ConfirmEmailChangeInput = {
	readonly token: string;
	// The session of the browser that opened the link, if it has one: kept when it is the account's.
	readonly sessionToken: string | null;
	readonly language: Language;
	readonly requestId: string;
};

// The account's new address.
export type ChangedEmail = {
	readonly email: string;
};

export type ConfirmEmailChange = (input: ConfirmEmailChangeInput) => Promise<ChangedEmail>;

/**
 * Moves the account to the address whose inbox the link reached. Every other session of the account
 * ends, as with a new password: they were opened under the old address. The old address is told, so
 * a change its owner did not make never goes unnoticed. Fails when another account took the address
 * since the link was sent.
 */
export function buildConfirmEmailChange(dependencies: ConfirmEmailChangeDependencies): ConfirmEmailChange {
	const { atomically } = dependencies;

	return async function confirmEmailChange(input: ConfirmEmailChangeInput): Promise<ChangedEmail> {
		async function moveWithTrail({ accounts, accountLinks, sessions, auditLog, events }: AccountTrail): Promise<ChangedEmail> {
			const link = await accountLinks.use(ACCOUNT_LINK_PURPOSE.change_email, hashToken(input.token));
			const account = link === null ? null : await accounts.findById(link.userId);
			const newEmail = link?.newEmail ?? null;

			if (account === null || newEmail === null) {
				throw new AccountLinkInvalidError('No address link with this token');
			}

			const isMoved = await accounts.changeEmail(account.user.id, newEmail);

			if (!isMoved) {
				throw new AccountLinkInvalidError('The address has an account now');
			}

			await accountLinks.deleteForUser(account.user.id, ACCOUNT_LINK_PURPOSE.change_email);
			await endSessionsBesides(sessions, account.user.id, input.sessionToken);
			await auditLog.record({ actorId: account.user.id, action: 'email_changed', requestId: input.requestId });

			const changed = {
				type: DOMAIN_EVENT_TYPE.email_changed,
				ownerId: account.user.id,
				previousEmail: account.user.email,
				language: input.language,
			} as const;

			await events.publish(changed);

			return { email: newEmail };
		}

		return atomically(moveWithTrail);
	};
}

// A session of another account, in the browser that opened the link, matches none of this
// account's: every one of them ends.
async function endSessionsBesides(sessions: SessionRepository, userId: UserId, sessionToken: string | null): Promise<void> {
	if (sessionToken === null) {
		await sessions.revokeAllForUser(userId);

		return;
	}

	await sessions.revokeOthersForUser(userId, hashToken(sessionToken));
}
