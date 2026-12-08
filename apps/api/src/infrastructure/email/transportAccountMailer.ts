import type { AccountEmail, AccountMailer } from '../../application/auth/accountMailer';
import { accountEmailMessage } from './accountEmailMessages';

// What the mailer needs of a nodemailer transport: SMTP locally (Mailpit) and in production SES,
// which nodemailer reaches through SMTP or through its own SES transport alike.
export type MailTransport = {
	sendMail(message: OutgoingMail): Promise<unknown>;
	close(): void;
};

export type OutgoingMail = {
	readonly from: string;
	readonly to: string;
	readonly subject: string;
	readonly text: string;
};

export type TransportAccountMailerOptions = {
	readonly transport: MailTransport;
	// The sender, as `Name <address>`.
	readonly from: string;
	// Where the links of the emails point: the web app.
	readonly appOrigin: string;
};

// The process ends through `close`: the emails go out in the background, after the answer to the
// request, and a pooled transport keeps its connections open until it is closed.
export type ClosableAccountMailer = AccountMailer & {
	close(): Promise<void>;
};

/**
 * Sends the account emails through a mail transport, in plain text and in the person's language.
 * Closing waits for the emails still going out, sent or failed, then closes the transport.
 */
export function createTransportAccountMailer(options: TransportAccountMailerOptions): ClosableAccountMailer {
	const { transport, from, appOrigin } = options;
	const inFlight = new Set<Promise<unknown>>();

	return {
		async send(email: AccountEmail): Promise<void> {
			const { subject, text } = accountEmailMessage(email, appOrigin);
			const delivery = transport.sendMail({ from, to: email.to, subject, text });

			inFlight.add(delivery);

			try {
				await delivery;
			} finally {
				inFlight.delete(delivery);
			}
		},
		async close(): Promise<void> {
			await Promise.allSettled(inFlight);
			transport.close();
		},
	};
}
