import { SECONDS_PER_HOUR } from '@archeion/shared';

import type { FailureLog } from '../shared/failureLog';
import { hashToken } from '../shared/secureTokens';
import type { AccountEmail, AccountMailer } from './accountMailer';

export type EmailCounts = {
	add(keyHash: string, windowSeconds: number): Promise<number>;
	// One counted that did not go after all.
	takeBack(keyHash: string, windowSeconds: number): Promise<void>;
};

// Signing up, a new password or a new address take a handful an hour; past this, someone is using the forms to fill a
// stranger's inbox.
const EMAILS_PER_ADDRESS = { max: 5, windowSeconds: SECONDS_PER_HOUR } as const;

/**
 * Whoever asks and from wherever. The count is one statement in the database, shared by every instance, keyed by the
 * address's digest: the address never reaches the table.
 */
export function capEmailsPerAddress(mailer: AccountMailer, counts: EmailCounts, failureLog: FailureLog): AccountMailer {
	return {
		async send(email: AccountEmail): Promise<void> {
			const keyHash = hashToken(`account-email:${email.to}`);
			const sent = await counts.add(keyHash, EMAILS_PER_ADDRESS.windowSeconds);

			if (sent > EMAILS_PER_ADDRESS.max) {
				failureLog.warn({ email: email.kind }, 'an account email was held back: too many to one address');

				return;
			}

			try {
				await mailer.send(email);
			} catch (error) {
				// The server refused it: the email is tried again later, and only the one that goes counts.
				await counts.takeBack(keyHash, EMAILS_PER_ADDRESS.windowSeconds);

				throw error;
			}
		},
	};
}
