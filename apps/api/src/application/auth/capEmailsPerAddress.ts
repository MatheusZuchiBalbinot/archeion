import { SECONDS_PER_HOUR } from '@archeion/shared';

import { hashToken } from '../secureTokens';
import type { FailureLog } from '../shared/failureLog';
import type { AccountEmail, AccountMailer } from './accountMailer';

// How many emails an address got in the current window, counted as each one goes.
export type EmailCounts = {
	add(keyHash: string, windowSeconds: number): Promise<number>;
	// One counted that did not go after all.
	takeBack(keyHash: string, windowSeconds: number): Promise<void>;
};

// A person signing up, asking for a new password or moving the account gets a handful an hour; past
// this, someone is using the forms to fill a stranger's inbox, and the address gets no more for now.
const EMAILS_PER_ADDRESS = { max: 5, windowSeconds: SECONDS_PER_HOUR } as const;

/**
 * Sends at most a few emails an hour to one address, whoever asks for them and from wherever. The
 * count is one statement in the database, the same for every instance, and keyed by the address's
 * digest: the address itself never reaches the table.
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
