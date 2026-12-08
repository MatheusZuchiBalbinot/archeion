import { createTransport } from 'nodemailer';

import type { MailTransport } from './transportAccountMailer';

// A server that does not answer must not hold an email, and the request's background work, forever.
const SMTP_TIMEOUT_MS = 10_000;

/**
 * An SMTP transport from a URL (`smtp://host:1025`, `smtps://user:password@host:465`), one pool of
 * connections for the whole process.
 */
export function createSmtpTransport(smtpUrl: URL): MailTransport {
	const options = {
		url: smtpUrl.href,
		pool: true,
		connectionTimeout: SMTP_TIMEOUT_MS,
		greetingTimeout: SMTP_TIMEOUT_MS,
		socketTimeout: SMTP_TIMEOUT_MS,
	};

	return createTransport(options);
}
