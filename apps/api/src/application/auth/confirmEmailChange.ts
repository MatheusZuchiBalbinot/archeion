import { ACCOUNT_LINK_PURPOSE, type Language } from '@archeion/shared';

import { ACCOUNT_EMAIL_KIND } from '../../constants/archeion';
import { AccountLinkInvalidError } from '../../domain/errors';
import { hashToken } from '../secureTokens';
import type { FailureLog } from '../shared/failureLog';
import type { Atomically } from '../shared/transact';
import type { AccountMailer } from './accountMailer';
import type { AccountTrail } from './ports';
import { sendInBackground } from './sendInBackground';

export type ConfirmEmailChangeDependencies = {
	readonly atomically: Atomically<AccountTrail>;
	readonly mailer: AccountMailer;
	readonly failureLog: FailureLog;
};

export type ConfirmEmailChangeInput = {
	readonly token: string;
	readonly language: Language;
	readonly requestId: string;
};

// The account's new address.
export type ChangedEmail = {
	readonly email: string;
};

export type ConfirmEmailChange = (input: ConfirmEmailChangeInput) => Promise<ChangedEmail>;

type MovedAccount = ChangedEmail & {
	readonly previousEmail: string;
};

/**
 * Moves the account to the address whose inbox the link reached. The old address is told, so a
 * change its owner did not make never goes unnoticed. Fails when another account took the address
 * since the link was sent.
 */
export function buildConfirmEmailChange(dependencies: ConfirmEmailChangeDependencies): ConfirmEmailChange {
	const { atomically, mailer, failureLog } = dependencies;

	return async function confirmEmailChange(input: ConfirmEmailChangeInput): Promise<ChangedEmail> {
		async function moveWithTrail({ accounts, accountLinks, auditLog }: AccountTrail): Promise<MovedAccount> {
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
			await auditLog.record({ actorId: account.user.id, action: 'email_changed', requestId: input.requestId });

			return { email: newEmail, previousEmail: account.user.email };
		}

		const moved = await atomically(moveWithTrail);

		sendInBackground(mailer, failureLog, {
			kind: ACCOUNT_EMAIL_KIND.email_changed,
			to: moved.previousEmail,
			language: input.language,
			newEmail: moved.email,
		});

		return { email: moved.email };
	};
}
