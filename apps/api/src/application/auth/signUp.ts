import { ACCOUNT_LINK_PURPOSE, DOMAIN_EVENT_TYPE, type Language, type UserId } from '@archeion/shared';

import { ACCOUNT_LINK_LIFETIME_SECONDS } from '../../constants/archeion';
import { normalizeEmail } from '../../domain/users/email';
import type { PasswordHasher } from '../shared/passwordHasher';
import type { Transact } from '../shared/transact';
import type { AccountRepository, AccountTrail, NewAccountLink } from './ports';
import { refuseWeakPassword } from './refuseWeakPassword';

export type SignUpDependencies = {
	readonly accounts: Pick<AccountRepository, 'createUnconfirmed' | 'findByEmail'>;
	readonly passwords: PasswordHasher;
	readonly transact: Transact<AccountTrail>;
};

export type SignUpInput = {
	readonly email: string;
	readonly password: string;
	readonly language: Language;
};

export type SignUp = (input: SignUpInput) => Promise<void>;

type Confirmation = {
	readonly userId: UserId;
	readonly passwordHash: string;
	readonly language: Language;
};

/**
 * Starts an account. The answer is the same whatever the address: a new one, or one waiting for its
 * confirmation, gets a link to confirm it; one with an account already gets a word saying so, and
 * the way to sign in or choose a new password. The password chosen here waits inside the link, and
 * the account takes it only when the address is confirmed: whoever signs up with an address that is
 * not theirs never sets the password of the account its owner will confirm. The emails go out from
 * the events, after the answer.
 */
export function buildSignUp(dependencies: SignUpDependencies): SignUp {
	const { accounts, passwords, transact } = dependencies;

	return async function signUp(input: SignUpInput): Promise<void> {
		const email = normalizeEmail(input.email);

		refuseWeakPassword(input.password, email);

		// Before anything about the address is known: the slow part takes the same time either way.
		const passwordHash = await passwords.hash(input.password);
		const createdId = await accounts.createUnconfirmed(email);

		if (createdId !== null) {
			await sendConfirmation({ userId: createdId, passwordHash, language: input.language });

			return;
		}

		const existing = await accounts.findByEmail(email);

		// Deleted in the meantime: nothing to tell, and the address is free for the next try.
		if (existing === null) {
			return;
		}

		if (!existing.isEmailVerified) {
			await sendConfirmation({ userId: existing.user.id, passwordHash, language: input.language });

			return;
		}

		const ownerId = existing.user.id;

		await transact(ownerId, ({ events }) => events.publish({ type: DOMAIN_EVENT_TYPE.sign_up_address_taken, ownerId, language: input.language }));
	};

	// Earlier confirmations of the address keep working: each sets the password it was sent with.
	async function sendConfirmation(confirmation: Confirmation): Promise<void> {
		const { userId, language } = confirmation;
		const link: NewAccountLink = {
			userId,
			purpose: ACCOUNT_LINK_PURPOSE.confirm_email,
			lifetimeSeconds: ACCOUNT_LINK_LIFETIME_SECONDS.confirm_email,
			passwordHash: confirmation.passwordHash,
			newEmail: null,
		};

		async function createAndTell({ accountLinks, events }: AccountTrail): Promise<void> {
			const linkId = await accountLinks.create(link);

			await events.publish({ type: DOMAIN_EVENT_TYPE.account_link_created, ownerId: userId, linkId, language });
		}

		await transact(userId, createAndTell);
	}
}
