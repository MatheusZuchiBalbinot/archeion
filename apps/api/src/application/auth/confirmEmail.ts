import { ACCOUNT_LINK_PURPOSE } from '@archeion/shared';

import { AccountLinkInvalidError } from '../../domain/errors';
import { hashToken } from '../shared/secureTokens';
import type { Atomically } from '../shared/transact';
import type { AccountTrail } from './authPorts';

export type ConfirmEmailDependencies = {
	readonly atomically: Atomically<AccountTrail>;
};

export type ConfirmEmailInput = {
	readonly token: string;
	readonly requestId: string;
};

// The confirmed address, for the sign-in page to fill in.
export type ConfirmedEmail = {
	readonly email: string;
};

export type ConfirmEmail = (input: ConfirmEmailInput) => Promise<ConfirmedEmail>;

/**
 * The account takes the password chosen with that link; every other confirmation stops working. It opens no session:
 * the link proves the inbox, and the password is typed to sign in, as always.
 */
export function buildConfirmEmail(dependencies: ConfirmEmailDependencies): ConfirmEmail {
	const { atomically } = dependencies;

	return function confirmEmail(input: ConfirmEmailInput): Promise<ConfirmedEmail> {
		// Whose account it is shows only once the link is taken.
		async function confirmWithTrail({ accounts, accountLinks, auditLog }: AccountTrail): Promise<ConfirmedEmail> {
			const link = await accountLinks.use(ACCOUNT_LINK_PURPOSE.confirm_email, hashToken(input.token));

			if (link === null || link.passwordHash === null) {
				throw new AccountLinkInvalidError('No confirmation link with this token');
			}

			const account = await accounts.findById(link.userId);
			const isConfirmed = account !== null && (await accounts.confirmAddress(link.userId, link.passwordHash));

			if (!isConfirmed) {
				throw new AccountLinkInvalidError('The address was confirmed already');
			}

			await accountLinks.deleteForUser(link.userId, ACCOUNT_LINK_PURPOSE.confirm_email);
			await auditLog.record({ actorId: link.userId, action: 'account_created', requestId: input.requestId });

			return { email: account.user.email };
		}

		return atomically(confirmWithTrail);
	};
}
