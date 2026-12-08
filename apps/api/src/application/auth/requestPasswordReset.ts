import { ACCOUNT_LINK_PURPOSE, DOMAIN_EVENT_TYPE, type Language } from '@archeion/shared';

import { ACCOUNT_LINK_LIFETIME_SECONDS } from '../../constants/archeion';
import { isDemoAccount } from '../../domain/users/demoAccount';
import { normalizeEmail } from '../../domain/users/email';
import type { Transact } from '../shared/transact';
import type { AccountRepository, AccountTrail, NewAccountLink } from './ports';

export type RequestPasswordResetDependencies = {
	readonly accounts: Pick<AccountRepository, 'findByEmail'>;
	readonly transact: Transact<AccountTrail>;
};

export type RequestPasswordResetInput = {
	readonly email: string;
	readonly language: Language;
};

export type RequestPasswordReset = (input: RequestPasswordResetInput) => Promise<void>;

/**
 * Emails a link to choose a new password, when the address has an account; the answer is the same
 * when it has none. Only the newest link works: asking again ends the one before. An account still
 * waiting for its confirmation gets one too, since choosing a password through the inbox confirms
 * the address as well; the shared demonstration never does.
 */
export function buildRequestPasswordReset(dependencies: RequestPasswordResetDependencies): RequestPasswordReset {
	const { accounts, transact } = dependencies;

	return async function requestPasswordReset(input: RequestPasswordResetInput): Promise<void> {
		const email = normalizeEmail(input.email);
		const account = await accounts.findByEmail(email);

		if (account === null || isDemoAccount(account.user)) {
			return;
		}

		const userId = account.user.id;
		const link: NewAccountLink = {
			userId,
			purpose: ACCOUNT_LINK_PURPOSE.reset_password,
			lifetimeSeconds: ACCOUNT_LINK_LIFETIME_SECONDS.reset_password,
			passwordHash: null,
			newEmail: null,
		};

		async function replaceLink({ accountLinks, events }: AccountTrail): Promise<void> {
			await accountLinks.deleteForUser(userId, ACCOUNT_LINK_PURPOSE.reset_password);

			const linkId = await accountLinks.create(link);

			await events.publish({ type: DOMAIN_EVENT_TYPE.account_link_created, ownerId: userId, linkId, language: input.language });
		}

		await transact(userId, replaceLink);
	};
}
