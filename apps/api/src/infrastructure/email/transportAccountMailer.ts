import type { AccountEmail, AccountMailer } from '../../application/auth/accountMailer';
import { accountEmailMessage } from './accountEmailMessages';

// SMTP locally (Mailpit) and SES in production, which nodemailer reaches through SMTP or its own SES transport alike.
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
	readonly from: string;
	readonly appOrigin: string;
};

// The emails go out after the answer, and a pooled transport keeps its connections open until it is closed.
export type ClosableAccountMailer = AccountMailer & {
	close(): Promise<void>;
};

/**
 * Plain text, in the person's language. Closing waits for the emails still going out, sent or failed, then closes the
 * transport.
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
