import { ACCOUNT_LINK_PURPOSE, type Language } from '@archeion/shared';

import { ACCOUNT_EMAIL_KIND, ACCOUNT_LINK_LIFETIME_SECONDS } from '../../constants/archeion';
import { normalizeEmail } from '../../domain/users/email';
import type { User } from '../../domain/users/user';
import { generateToken, hashToken } from '../secureTokens';
import type { FailureLog } from '../shared/failureLog';
import type { Transact } from '../shared/transact';
import type { AccountMailer } from './accountMailer';
import type { AccountRepository, AccountTrail } from './ports';
import { sendInBackground } from './sendInBackground';
import { verifyAccountPassword, type PasswordCheck } from './verifyAccountPassword';

export type RequestEmailChangeDependencies = PasswordCheck & {
	readonly accounts: Pick<AccountRepository, 'findById' | 'findByEmail'>;
	readonly transact: Transact<AccountTrail>;
	readonly mailer: AccountMailer;
	readonly failureLog: FailureLog;
};

export type RequestEmailChangeInput = {
	readonly user: User;
	readonly password: string;
	readonly newEmail: string;
	readonly language: Language;
};

export type RequestEmailChange = (input: RequestEmailChangeInput) => Promise<void>;

/**
 * Sends the new address a link that moves the account to it; nothing changes until it is opened, so
 * a typo never takes the account to an inbox nobody reads. The current password comes first. An
 * address that has an account already gets a word saying so instead, and the answer is the same.
 */
export function buildRequestEmailChange(dependencies: RequestEmailChangeDependencies): RequestEmailChange {
	const { accounts, transact, mailer, failureLog } = dependencies;

	return async function requestEmailChange(input: RequestEmailChangeInput): Promise<void> {
		const userId = input.user.id;
		const newEmail = normalizeEmail(input.newEmail);

		await verifyAccountPassword(dependencies, userId, input.password);

		if (newEmail === input.user.email) {
			return;
		}

		const holder = await accounts.findByEmail(newEmail);

		if (holder !== null) {
			sendInBackground(mailer, failureLog, { kind: ACCOUNT_EMAIL_KIND.address_in_use, to: newEmail, language: input.language });

			return;
		}

		const token = generateToken();
		const link = {
			userId,
			purpose: ACCOUNT_LINK_PURPOSE.change_email,
			tokenHash: hashToken(token),
			lifetimeSeconds: ACCOUNT_LINK_LIFETIME_SECONDS.change_email,
			passwordHash: null,
			newEmail,
		};

		// Only the newest request works: an earlier one, maybe to a mistyped address, stops.
		async function replaceLink({ accountLinks }: AccountTrail): Promise<void> {
			await accountLinks.deleteForUser(userId, ACCOUNT_LINK_PURPOSE.change_email);
			await accountLinks.create(link);
		}

		await transact(userId, replaceLink);
		sendInBackground(mailer, failureLog, { kind: ACCOUNT_EMAIL_KIND.confirm_new_email, to: newEmail, language: input.language, token });
	};
}
