import { describe, expect, it } from 'vitest';

import { ACCOUNT_EMAIL_KIND } from '../../constants/archeion';
import type { AccountEmail } from './accountMailer';
import { capEmailsPerAddress, type EmailCounts } from './capEmailsPerAddress';

const ANA: AccountEmail = { kind: ACCOUNT_EMAIL_KIND.address_in_use, to: 'ana@example.com', language: 'en' };
const BRUNO: AccountEmail = { kind: ACCOUNT_EMAIL_KIND.address_in_use, to: 'bruno@example.com', language: 'en' };

function createCounts(): EmailCounts & { readonly keys: () => ReadonlyArray<string> } {
	const counts = new Map<string, number>();

	return {
		add(keyHash) {
			counts.set(keyHash, (counts.get(keyHash) ?? 0) + 1);

			return Promise.resolve(counts.get(keyHash) ?? 0);
		},
		keys: () => [...counts.keys()],
	};
}

describe('capEmailsPerAddress', () => {
	it('sends five emails an hour to one address and holds back the rest, telling the log the kind only', async () => {
		const sent: Array<AccountEmail> = [];
		const warnings: Array<object> = [];
		const counts = createCounts();
		const mailer = capEmailsPerAddress({ send: (email) => Promise.resolve(void sent.push(email)) }, counts, {
			warn: (fields) => warnings.push(fields),
		});

		for (const _email of Array.from({ length: 7 })) {
			await mailer.send(ANA);
		}

		await mailer.send(BRUNO);

		expect(sent.filter((email) => email.to === ANA.to)).toHaveLength(5);
		expect(sent.filter((email) => email.to === BRUNO.to)).toHaveLength(1);
		expect(warnings).toEqual([{ email: 'address_in_use' }, { email: 'address_in_use' }]);
	});

	it('counts by the digest of the address, never the address itself', async () => {
		const counts = createCounts();
		const mailer = capEmailsPerAddress({ send: () => Promise.resolve() }, counts, { warn: () => undefined });

		await mailer.send(ANA);

		expect(counts.keys()).toHaveLength(1);
		expect(counts.keys()[0]).not.toContain('ana');
	});
});
