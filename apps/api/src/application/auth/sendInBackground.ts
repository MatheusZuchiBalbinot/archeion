import type { FailureLog } from '../shared/failureLog';
import type { AccountEmail, AccountMailer } from './accountMailer';

/**
 * Hands the email to the mailer without waiting for it: the answer to the request takes as long
 * whether an email goes or not, so its timing never tells whether an address has an account. A
 * failure is logged by kind only, never with the address or the token.
 */
export function sendInBackground(mailer: AccountMailer, failureLog: FailureLog, email: AccountEmail): void {
	mailer.send(email).catch((error: unknown) => failureLog.warn({ err: error, email: email.kind }, 'an account email was not sent'));
}
