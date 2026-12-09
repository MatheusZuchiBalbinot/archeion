import { describe, expect, it } from 'vitest';

import { LANGUAGES, WEB_ROUTES } from '@archeion/shared';

import type { AccountEmail } from '../../application/auth/accountMailer';
import { ACCOUNT_EMAIL_KIND } from '../../constants/archeion';
import { accountEmailMessage } from './accountEmailMessages';

const ORIGIN = 'https://drive.example';
// Stands for a link's token, with the "-" and "_" of base64url: what a link must carry untouched.
const TOKEN = 'link-token_from-the-email';

const TOKEN_LINKS = [
	[ACCOUNT_EMAIL_KIND.confirm_email, WEB_ROUTES.verifyEmail],
	[ACCOUNT_EMAIL_KIND.reset_password, WEB_ROUTES.resetPassword],
	[ACCOUNT_EMAIL_KIND.confirm_new_email, WEB_ROUTES.confirmEmail],
] as const;

function everyEmail(): ReadonlyArray<AccountEmail> {
	return LANGUAGES.flatMap((language) => [
		...TOKEN_LINKS.map(([kind]) => ({ kind, to: 'ana@example.com', language, token: TOKEN })),
		{ kind: ACCOUNT_EMAIL_KIND.address_in_use, to: 'ana@example.com', language },
		{ kind: ACCOUNT_EMAIL_KIND.email_changed, to: 'ana@example.com', language, newEmail: 'ana.nova@example.com' },
		{ kind: ACCOUNT_EMAIL_KIND.password_changed, to: 'ana@example.com', language },
	]);
}

describe('accountEmailMessage', () => {
	it.each(TOKEN_LINKS)(
		'puts the token of a %s email in the fragment of a link to %s, which no server ever gets',
		(kind, route) => {
			const { text } = accountEmailMessage({ kind, to: 'ana@example.com', language: 'en', token: TOKEN }, ORIGIN);

			expect(text).toContain(`${ORIGIN}${route}#token=${TOKEN}`);
			expect(text).not.toContain(`?token=`);
		},
	);

	it('links an address that has an account to signing in and to choosing a new password, with no token', () => {
		const { text } = accountEmailMessage(
			{ kind: ACCOUNT_EMAIL_KIND.address_in_use, to: 'ana@example.com', language: 'pt-BR' },
			ORIGIN,
		);

		expect(text).toContain(`${ORIGIN}${WEB_ROUTES.signIn}`);
		expect(text).toContain(`${ORIGIN}${WEB_ROUTES.forgotPassword}`);
		expect(text).not.toContain('#');
	});

	it('tells the old address the new one, and links nowhere', () => {
		const email: AccountEmail = {
			kind: ACCOUNT_EMAIL_KIND.email_changed,
			to: 'ana@example.com',
			language: 'en',
			newEmail: 'ana.nova@example.com',
		};
		const { text } = accountEmailMessage(email, ORIGIN);

		expect(text).toContain('ana.nova@example.com');
		expect(text).not.toContain(ORIGIN);
	});

	it('points a changed password the person did not choose to a new one, with no token', () => {
		const { text } = accountEmailMessage(
			{ kind: ACCOUNT_EMAIL_KIND.password_changed, to: 'ana@example.com', language: 'pt-BR' },
			ORIGIN,
		);

		expect(text).toContain(`${ORIGIN}${WEB_ROUTES.forgotPassword}`);
		expect(text).not.toContain('#');
	});

	it('speaks the person’s language', () => {
		const email = { kind: ACCOUNT_EMAIL_KIND.confirm_email, to: 'ana@example.com', token: TOKEN } as const;

		expect(accountEmailMessage({ ...email, language: 'pt-BR' }, ORIGIN).subject).toBe(
			'Confirme seu e-mail no Archeion',
		);
		expect(accountEmailMessage({ ...email, language: 'en' }, ORIGIN).subject).toBe('Confirm your email for Archeion');
	});

	it.each(everyEmail())('writes a subject and a plain text, signed, for $kind in $language', (email) => {
		const { subject, text } = accountEmailMessage(email, ORIGIN);

		expect(subject.length).toBeGreaterThan(0);
		expect(subject).not.toContain('\n');
		expect(text).not.toMatch(/<[a-z]/i);
		expect(text.endsWith('— Archeion')).toBe(true);
	});

	it('writes every email differently in each language', () => {
		const subjects = everyEmail().map((email) => accountEmailMessage(email, ORIGIN).subject);

		expect(new Set(subjects).size).toBe(subjects.length);
	});
});
