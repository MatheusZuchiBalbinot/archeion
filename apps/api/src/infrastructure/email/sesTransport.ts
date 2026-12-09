import { SendEmailCommand, SESv2Client } from '@aws-sdk/client-sesv2';
import { createTransport } from 'nodemailer';

import type { MailTransport } from './transportAccountMailer';

// An SES that does not answer must not hold an email, and the worker's round, forever.
const SES_TIMEOUT_MS = 10_000;

/**
 * SES's API over HTTPS, signed with the credentials the AWS SDK finds: on AWS, the machine's role, so no password is
 * kept anywhere.
 */
export function createSesTransport(region: string): MailTransport {
	const requestHandler = { connectionTimeout: SES_TIMEOUT_MS, requestTimeout: SES_TIMEOUT_MS };
	const sesClient = new SESv2Client({ region, requestHandler });

	return createTransport({ SES: { sesClient, SendEmailCommand } });
}
