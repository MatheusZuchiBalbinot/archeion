import { createTransport } from 'nodemailer';
import { describe, expect, it } from 'vitest';

import { ACCOUNT_EMAIL_KIND } from '../../constants/archeion';
import { createTransportAccountMailer, type MailTransport, type OutgoingMail } from './transportAccountMailer';

const FROM = 'Archeion <no-reply@drive.example>';
const ORIGIN = 'https://drive.example';
const ADDRESS_IN_USE = { kind: ACCOUNT_EMAIL_KIND.address_in_use, to: 'ana@example.com', language: 'en' } as const;

describe('the mailer over a mail transport', () => {
	it('hands the transport the sender, the address and the text in the person’s language', async () => {
		const handed: Array<OutgoingMail> = [];
		const transport: MailTransport = {
			sendMail: (message) => Promise.resolve(handed.push(message)),
			close: () => undefined,
		};
		const mailer = createTransportAccountMailer({ transport, from: FROM, appOrigin: ORIGIN });

		await mailer.send({
			kind: ACCOUNT_EMAIL_KIND.reset_password,
			to: 'ana@example.com',
			language: 'pt-BR',
			token: 'the-token',
		});

		expect(handed).toHaveLength(1);
		expect(handed[0]).toMatchObject({
			from: FROM,
			to: 'ana@example.com',
			subject: 'Escolha uma nova senha no Archeion',
		});
		expect(handed[0]?.text).toContain(`${ORIGIN}/reset-password#token=the-token`);
	});

	// nodemailer's own JSON transport builds the message as SMTP would, without a server.
	it('makes a plain text email nodemailer accepts, with no HTML part', async () => {
		const transport = createTransport({ jsonTransport: true });
		const sent: Array<unknown> = [];
		const recording: MailTransport = {
			async sendMail(message) {
				const info = await transport.sendMail(message);

				sent.push(JSON.parse(String(info.message)));

				return info;
			},
			close: () => transport.close(),
		};
		const mailer = createTransportAccountMailer({ transport: recording, from: FROM, appOrigin: ORIGIN });

		await mailer.send({ kind: ACCOUNT_EMAIL_KIND.address_in_use, to: 'ana@example.com', language: 'en' });

		expect(sent[0]).toMatchObject({
			from: { address: 'no-reply@drive.example', name: 'Archeion' },
			to: [{ address: 'ana@example.com', name: '' }],
			subject: 'This email already has an Archeion account',
		});
		expect(sent[0]).not.toHaveProperty('html');
	});

	it('lets a failure of the transport reach the caller, which logs it', async () => {
		const transport: MailTransport = {
			sendMail: () => Promise.reject(new Error('connection refused')),
			close: () => undefined,
		};
		const mailer = createTransportAccountMailer({ transport, from: FROM, appOrigin: ORIGIN });
		const email = { kind: ACCOUNT_EMAIL_KIND.address_in_use, to: 'ana@example.com', language: 'en' } as const;

		await expect(mailer.send(email)).rejects.toThrow('connection refused');
	});

	it('closes the transport only once the emails still going out are sent', async () => {
		const steps: Array<string> = [];
		let finishSending = (): void => undefined;
		const transport: MailTransport = {
			sendMail: () => new Promise((resolve) => (finishSending = () => resolve(steps.push('sent')))),
			close: () => void steps.push('closed'),
		};
		const mailer = createTransportAccountMailer({ transport, from: FROM, appOrigin: ORIGIN });
		const sending = mailer.send(ADDRESS_IN_USE);
		const closing = mailer.close();

		finishSending();
		await Promise.all([sending, closing]);

		expect(steps).toEqual(['sent', 'closed']);
	});

	it('closes the transport even when an email still going out fails', async () => {
		let isClosed = false;
		const transport: MailTransport = {
			sendMail: () => Promise.reject(new Error('connection refused')),
			close: () => void (isClosed = true),
		};
		const mailer = createTransportAccountMailer({ transport, from: FROM, appOrigin: ORIGIN });
		const sending = mailer.send(ADDRESS_IN_USE);

		await mailer.close();

		expect(isClosed).toBe(true);
		await expect(sending).rejects.toThrow('connection refused');
	});
});
