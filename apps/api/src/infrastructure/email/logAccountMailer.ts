import type { AccountEmail, AccountMailer } from '../../application/auth/accountMailer';
import type { EmailLogger } from './logEmailSender';

const MESSAGE = 'account email not sent: no mail server set up';

/**
 * Stands in for a mail server where none is set up: each email becomes a log line with its kind
 * and language. Never the address nor the link, whose token opens the account.
 */
export function createLogAccountMailer(logger: EmailLogger): AccountMailer {
	return {
		send(email: AccountEmail): Promise<void> {
			logger.info({ email: email.kind, language: email.language }, MESSAGE);

			return Promise.resolve();
		},
	};
}
