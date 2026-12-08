import type { AccountMailer } from '../../application/auth/accountMailer';
import { createLogAccountMailer } from './logAccountMailer';
import type { EmailLogger } from './logEmailSender';
import { createSmtpTransport } from './smtpTransport';
import { createTransportAccountMailer } from './transportAccountMailer';

export type AccountMailerSettings = {
	readonly smtpUrl: URL | null;
	readonly from: string;
	readonly appOrigin: string;
};

/**
 * The mail server when one is set up, or the log, where nothing goes out.
 */
export function createAccountMailer(settings: AccountMailerSettings, logger: EmailLogger): AccountMailer {
	if (settings.smtpUrl === null) {
		return createLogAccountMailer(logger);
	}

	const transport = createSmtpTransport(settings.smtpUrl);

	return createTransportAccountMailer({ transport, from: settings.from, appOrigin: settings.appOrigin });
}
