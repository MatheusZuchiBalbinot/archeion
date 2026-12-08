import { ACCOUNT_LINK_PURPOSE, type Language } from '@archeion/shared';

import { ACCOUNT_EMAIL_KIND, ACCOUNT_LINK_LIFETIME_SECONDS } from '../../constants/archeion';
import { isDemoAccount } from '../../domain/users/demoAccount';
import { normalizeEmail } from '../../domain/users/email';
import { generateToken, hashToken } from '../secureTokens';
import type { FailureLog } from '../shared/failureLog';
import type { Transact } from '../shared/transact';
import type { AccountMailer } from './accountMailer';
import type { AccountRepository, AccountTrail } from './ports';
import { sendInBackground } from './sendInBackground';

export type RequestPasswordResetDependencies = {
	readonly accounts: Pick<AccountRepository, 'findByEmail'>;
	readonly transact: Transact<AccountTrail>;
	readonly mailer: AccountMailer;
	readonly failureLog: FailureLog;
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
	const { accounts, transact, mailer, failureLog } = dependencies;

	return async function requestPasswordReset(input: RequestPasswordResetInput): Promise<void> {
		const email = normalizeEmail(input.email);
		const account = await accounts.findByEmail(email);

		if (account === null || isDemoAccount(account.user)) {
			return;
		}

		const userId = account.user.id;
		const token = generateToken();
		const link = {
			userId,
			purpose: ACCOUNT_LINK_PURPOSE.reset_password,
			tokenHash: hashToken(token),
			lifetimeSeconds: ACCOUNT_LINK_LIFETIME_SECONDS.reset_password,
			passwordHash: null,
			newEmail: null,
		};

		async function replaceLink({ accountLinks }: AccountTrail): Promise<void> {
			await accountLinks.deleteForUser(userId, ACCOUNT_LINK_PURPOSE.reset_password);
			await accountLinks.create(link);
		}

		await transact(userId, replaceLink);
		sendInBackground(mailer, failureLog, { kind: ACCOUNT_EMAIL_KIND.reset_password, to: email, language: input.language, token });
	};
}
