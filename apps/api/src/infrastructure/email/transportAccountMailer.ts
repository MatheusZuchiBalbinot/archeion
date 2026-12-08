import type { AccountEmail, AccountMailer } from '../../application/auth/accountMailer';
import { accountEmailMessage } from './accountEmailMessages';

// What the mailer needs of a nodemailer transport: SMTP locally (Mailpit) and in production SES,
// which nodemailer reaches through SMTP or through its own SES transport alike.
export type MailTransport = {
	sendMail(message: OutgoingMail): Promise<unknown>;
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

/**
 * Sends the account emails through a mail transport, in plain text and in the person's language.
 */
export function createTransportAccountMailer(options: TransportAccountMailerOptions): AccountMailer {
	const { transport, from, appOrigin } = options;

	return {
		async send(email: AccountEmail): Promise<void> {
			const { subject, text } = accountEmailMessage(email, appOrigin);

			await transport.sendMail({ from, to: email.to, subject, text });
		},
	};
}
