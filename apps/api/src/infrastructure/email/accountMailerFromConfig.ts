import { createLogAccountMailer } from './logAccountMailer';
import type { EmailLogger } from './logEmailSender';
import { createSesTransport } from './sesTransport';
import { createSmtpTransport } from './smtpTransport';
import { createTransportAccountMailer, type ClosableAccountMailer, type MailTransport } from './transportAccountMailer';

export type AccountMailerSettings = {
	readonly smtpUrl: URL | null;
	readonly sesRegion: string | null;
	readonly from: string;
	readonly appOrigin: string;
};

export function createAccountMailer(settings: AccountMailerSettings, logger: EmailLogger): ClosableAccountMailer {
	const transport = transportOf(settings);

	if (transport === null) {
		return { ...createLogAccountMailer(logger), close: () => Promise.resolve() };
	}

	return createTransportAccountMailer({ transport, from: settings.from, appOrigin: settings.appOrigin });
}

// The config lets one of them be set at most.
function transportOf(settings: AccountMailerSettings): MailTransport | null {
	if (settings.sesRegion !== null) {
		return createSesTransport(settings.sesRegion);
	}

	if (settings.smtpUrl !== null) {
		return createSmtpTransport(settings.smtpUrl);
	}

	return null;
}
