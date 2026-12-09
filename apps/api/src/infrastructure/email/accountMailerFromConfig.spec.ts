import { describe, expect, it } from 'vitest';

import { ACCOUNT_EMAIL_KIND } from '../../constants/archeion';
import { createAccountMailer } from './accountMailerFromConfig';

describe('createAccountMailer', () => {
	it('logs the emails where no mail server is set up', async () => {
		const lines: Array<object> = [];
		const settings = {
			smtpUrl: null,
			sesRegion: null,
			from: 'Archeion <a@b.example>',
			appOrigin: 'http://localhost:5173',
		};
		const mailer = createAccountMailer(settings, { info: (fields) => lines.push(fields) });

		await mailer.send({ kind: ACCOUNT_EMAIL_KIND.address_in_use, to: 'ana@example.com', language: 'en' });

		expect(lines).toEqual([{ email: 'address_in_use', language: 'en' }]);
	});
});
