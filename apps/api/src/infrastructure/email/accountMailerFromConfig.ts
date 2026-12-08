import { createLogAccountMailer } from './logAccountMailer';
import type { EmailLogger } from './logEmailSender';
import { createSmtpTransport } from './smtpTransport';
import { createTransportAccountMailer, type ClosableAccountMailer } from './transportAccountMailer';

export type AccountMailerSettings = {
	readonly smtpUrl: URL | null;
	readonly from: string;
	readonly appOrigin: string;
};

/**
 * The mail server when one is set up, or the log, where nothing goes out.
 */
export function createAccountMailer(settings: AccountMailerSettings, logger: EmailLogger): ClosableAccountMailer {
	if (settings.smtpUrl === null) {
		return { ...createLogAccountMailer(logger), close: () => Promise.resolve() };
	}

	const transport = createSmtpTransport(settings.smtpUrl);

	return createTransportAccountMailer({ transport, from: settings.from, appOrigin: settings.appOrigin });
}
