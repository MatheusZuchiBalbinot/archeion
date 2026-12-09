import { ACCOUNT_LINK_PURPOSE, DOMAIN_EVENT_TYPE, type Language } from '@archeion/shared';

import { ACCOUNT_LINK_LIFETIME_SECONDS } from '../../constants/archeion';
import { normalizeEmail } from '../../domain/users/email';
import type { User } from '../../domain/users/user';
import type { Transact } from '../shared/transact';
import type { AccountRepository, AccountTrail } from './authPorts';
import { verifyAccountPassword, type PasswordCheck } from './verifyAccountPassword';

export type RequestEmailChangeDependencies = PasswordCheck & {
	readonly accounts: Pick<AccountRepository, 'findById' | 'findByEmail'>;
	readonly transact: Transact<AccountTrail>;
};

export type RequestEmailChangeInput = {
	readonly user: User;
	readonly password: string;
	readonly newEmail: string;
	readonly language: Language;
};

export type RequestEmailChange = (input: RequestEmailChangeInput) => Promise<void>;

/**
 * Nothing changes until the link is opened, so a typo never takes the account to an inbox nobody reads. An address that
 * has an account already gets a word saying so instead, and the answer is the same.
 */
export function buildRequestEmailChange(dependencies: RequestEmailChangeDependencies): RequestEmailChange {
	const { accounts, transact } = dependencies;

	return async function requestEmailChange(input: RequestEmailChangeInput): Promise<void> {
		const userId = input.user.id;
		const newEmail = normalizeEmail(input.newEmail);

		await verifyAccountPassword(dependencies, userId, input.password);

		if (newEmail === input.user.email) {
			return;
		}

		const holder = await accounts.findByEmail(newEmail);

		if (holder !== null) {
			const holderId = holder.user.id;
			const taken = {
				type: DOMAIN_EVENT_TYPE.email_change_address_taken,
				ownerId: holderId,
				language: input.language,
			} as const;

			await transact(holderId, ({ events }) => events.publish(taken));

			return;
		}

		// An earlier request, maybe to a mistyped address, stops working.
		async function replaceLink({ accountLinks, events }: AccountTrail): Promise<void> {
			await accountLinks.deleteForUser(userId, ACCOUNT_LINK_PURPOSE.change_email);

			const linkId = await accountLinks.create({
				userId,
				purpose: ACCOUNT_LINK_PURPOSE.change_email,
				lifetimeSeconds: ACCOUNT_LINK_LIFETIME_SECONDS.change_email,
				passwordHash: null,
				newEmail,
			});

			await events.publish({
				type: DOMAIN_EVENT_TYPE.account_link_created,
				ownerId: userId,
				linkId,
				language: input.language,
			});
		}

		await transact(userId, replaceLink);
	};
}
