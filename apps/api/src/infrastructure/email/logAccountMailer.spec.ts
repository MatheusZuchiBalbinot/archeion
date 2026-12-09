import { describe, expect, it } from 'vitest';

import { ACCOUNT_EMAIL_KIND } from '../../constants/archeion';
import { createLogAccountMailer } from './logAccountMailer';

describe('the account mailer that only logs', () => {
	it('logs the kind and the language, never the address nor the token that opens the account', async () => {
		const lines: Array<Record<string, unknown>> = [];
		const mailer = createLogAccountMailer({ info: (fields) => lines.push({ ...fields }) });

		await mailer.send({
			kind: ACCOUNT_EMAIL_KIND.reset_password,
			to: 'ana@example.com',
			language: 'pt-BR',
			token: 'secret-token',
		});

		expect(lines).toEqual([{ email: 'reset_password', language: 'pt-BR' }]);
		expect(JSON.stringify(lines)).not.toMatch(/ana|secret-token/);
	});
});
