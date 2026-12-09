import type { LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { accountAddressSchema, API_PATHS, meResponseSchema } from '@archeion/shared';

import { ACCOUNT_EMAIL_KIND } from '../../../constants/archeion';
import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, SAME_ORIGIN, TEST_PASSWORD, type TestApp } from '../../../test/buildTestApp';

const ANA_EMAIL = 'ana@example.com';
const BRUNO_EMAIL = 'bruno@example.com';
const NEW_EMAIL = 'ana.nova@example.com';
const NEW_PASSWORD = 'a much better passphrase';

describe('the signed-in person’s password and email', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let ana: Person;

	beforeEach(async () => {
		testApp = await buildTestApp();
		actions = createApiActions(testApp);
		ana = await actions.signInPerson(ANA_EMAIL);
	});

	afterEach(async () => {
		await testApp.close();
	});

	function signIn(email: string, password: string): Promise<LightMyRequestResponse> {
		return testApp.app.inject({
			method: 'POST',
			url: API_PATHS.signIn,
			headers: SAME_ORIGIN,
			payload: { email, password },
		});
	}

	function changePassword(
		person: Person,
		currentPassword: string,
		newPassword: string,
	): Promise<LightMyRequestResponse> {
		return actions.send(person, 'PUT', API_PATHS.mePassword, { currentPassword, newPassword, language: 'en' });
	}

	function changeEmail(person: Person, email: string, password = TEST_PASSWORD): Promise<LightMyRequestResponse> {
		return actions.send(person, 'POST', API_PATHS.meEmail, { password, email, language: 'pt-BR' });
	}

	function confirmEmailChange(token: string): Promise<LightMyRequestResponse> {
		return testApp.app.inject({
			method: 'POST',
			url: API_PATHS.emailChangeConfirm,
			headers: SAME_ORIGIN,
			payload: { token, language: 'en' },
		});
	}

	async function countAuditEvents(action: string): Promise<number> {
		const result = await testApp.database.pool.query(
			'select count(*)::int as total from audit_events where action = $1',
			[action],
		);

		return Number(result.rows[0]?.total);
	}

	async function emailOf(person: Person): Promise<string> {
		return meResponseSchema.parse((await actions.send(person, 'GET', API_PATHS.me)).json()).email;
	}

	describe('changing the password', () => {
		it('takes the new one, ends the other sessions and keeps this one, as a recent sign-in', async () => {
			const phone = await actions.signInPerson(ANA_EMAIL);
			const response = await changePassword(ana, TEST_PASSWORD, NEW_PASSWORD);

			expect(response.statusCode).toBe(204);
			expect((await actions.send(phone, 'GET', API_PATHS.me)).statusCode).toBe(401);
			expect((await actions.send(ana, 'GET', API_PATHS.me)).statusCode).toBe(200);
			expect((await actions.send(ana, 'POST', API_PATHS.signOutEverywhere)).statusCode).toBe(204);
		});

		it('opens the account to the new password only', async () => {
			await changePassword(ana, TEST_PASSWORD, NEW_PASSWORD);

			expect(errorCodeOf(await signIn(ANA_EMAIL, TEST_PASSWORD))).toBe('invalid_credentials');
			expect((await signIn(ANA_EMAIL, NEW_PASSWORD)).statusCode).toBe(204);
			expect(await countAuditEvents('password_changed')).toBe(1);
		});

		it('tells the account’s address that the password changed', async () => {
			await changePassword(ana, TEST_PASSWORD, NEW_PASSWORD);

			const notice = await testApp.mailer.take(ANA_EMAIL, ACCOUNT_EMAIL_KIND.password_changed);

			expect(notice).toEqual({ kind: ACCOUNT_EMAIL_KIND.password_changed, to: ANA_EMAIL, language: 'en' });
		});

		it('asks for the current password, keeps the session when it is wrong, and sends nothing', async () => {
			const response = await changePassword(ana, 'not the password at all', NEW_PASSWORD);

			expect(response.statusCode).toBe(401);
			expect(errorCodeOf(response)).toBe('invalid_credentials');
			expect((await actions.send(ana, 'GET', API_PATHS.me)).statusCode).toBe(200);
			expect((await signIn(ANA_EMAIL, TEST_PASSWORD)).statusCode).toBe(204);
			expect(await testApp.mailer.sent()).toEqual([]);
		});

		it.each([
			['common', 'password1234', 'password_too_weak'],
			['the account’s own address', 'my address is ana@example.com', 'password_too_weak'],
			['too short', 'short', 'validation_failed'],
		])('refuses a new password that is %s', async (_case, newPassword, code) => {
			const response = await changePassword(ana, TEST_PASSWORD, newPassword);

			expect(response.statusCode).toBe(400);
			expect(errorCodeOf(response)).toBe(code);
			expect((await signIn(ANA_EMAIL, TEST_PASSWORD)).statusCode).toBe(204);
		});

		it('voids a link to choose a new password sent before it', async () => {
			await testApp.app.inject({
				method: 'POST',
				url: API_PATHS.passwordResetRequest,
				headers: SAME_ORIGIN,
				payload: { email: ANA_EMAIL, language: 'en' },
			});

			const token = await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.reset_password);

			await changePassword(ana, TEST_PASSWORD, NEW_PASSWORD);

			const reset = await testApp.app.inject({
				method: 'POST',
				url: API_PATHS.passwordReset,
				headers: SAME_ORIGIN,
				payload: { token, password: 'yet another passphrase', language: 'en' },
			});

			expect(errorCodeOf(reset)).toBe('account_link_invalid');
		});
	});

	describe('changing the email', () => {
		it('sends a link to the new address, and moves the account only once it is opened', async () => {
			const response = await changeEmail(ana, NEW_EMAIL);
			const token = await testApp.mailer.takeToken(NEW_EMAIL, ACCOUNT_EMAIL_KIND.confirm_new_email);

			expect(response.statusCode).toBe(202);
			expect(await emailOf(ana)).toBe(ANA_EMAIL);

			const confirmation = await actions.send(ana, 'POST', API_PATHS.emailChangeConfirm, { token, language: 'en' });

			expect(confirmation.statusCode).toBe(200);
			expect(accountAddressSchema.parse(confirmation.json())).toEqual({ email: NEW_EMAIL });
			expect(await emailOf(ana)).toBe(NEW_EMAIL);
			expect(await countAuditEvents('email_changed')).toBe(1);
		});

		it('tells the old address where the account went', async () => {
			await changeEmail(ana, NEW_EMAIL);
			await confirmEmailChange(await testApp.mailer.takeToken(NEW_EMAIL, ACCOUNT_EMAIL_KIND.confirm_new_email));

			const notice = await testApp.mailer.take(ANA_EMAIL, ACCOUNT_EMAIL_KIND.email_changed);

			expect(notice).toEqual({
				kind: ACCOUNT_EMAIL_KIND.email_changed,
				to: ANA_EMAIL,
				language: 'en',
				newEmail: NEW_EMAIL,
			});
		});

		it('ends the account’s other sessions once the new address is confirmed, and keeps the one confirming it', async () => {
			const phone = await actions.signInPerson(ANA_EMAIL);

			await changeEmail(ana, NEW_EMAIL);

			const token = await testApp.mailer.takeToken(NEW_EMAIL, ACCOUNT_EMAIL_KIND.confirm_new_email);
			const confirmation = await actions.send(ana, 'POST', API_PATHS.emailChangeConfirm, { token, language: 'en' });

			expect(confirmation.statusCode).toBe(200);
			expect((await actions.send(phone, 'GET', API_PATHS.me)).statusCode).toBe(401);
			expect((await actions.send(ana, 'GET', API_PATHS.me)).statusCode).toBe(200);
		});

		it('ends every session of the account when the link is opened in a browser signed out', async () => {
			await changeEmail(ana, NEW_EMAIL);
			await confirmEmailChange(await testApp.mailer.takeToken(NEW_EMAIL, ACCOUNT_EMAIL_KIND.confirm_new_email));

			expect((await actions.send(ana, 'GET', API_PATHS.me)).statusCode).toBe(401);
		});

		it('ends every session of the account when the link is opened in a browser signed in to another account', async () => {
			const bruno = await actions.signInPerson(BRUNO_EMAIL);

			await changeEmail(ana, NEW_EMAIL);

			const token = await testApp.mailer.takeToken(NEW_EMAIL, ACCOUNT_EMAIL_KIND.confirm_new_email);

			expect(
				(await actions.send(bruno, 'POST', API_PATHS.emailChangeConfirm, { token, language: 'en' })).statusCode,
			).toBe(200);
			expect((await actions.send(ana, 'GET', API_PATHS.me)).statusCode).toBe(401);
			expect((await actions.send(bruno, 'GET', API_PATHS.me)).statusCode).toBe(200);
		});

		it('signs in with the new address afterwards, and no longer with the old one', async () => {
			await changeEmail(ana, 'Ana.Nova@Example.com');
			await confirmEmailChange(await testApp.mailer.takeToken(NEW_EMAIL, ACCOUNT_EMAIL_KIND.confirm_new_email));

			expect((await signIn(NEW_EMAIL, TEST_PASSWORD)).statusCode).toBe(204);
			expect(errorCodeOf(await signIn(ANA_EMAIL, TEST_PASSWORD))).toBe('invalid_credentials');
		});

		it('asks for the password, and sends nothing when it is wrong', async () => {
			const response = await changeEmail(ana, NEW_EMAIL, 'not the password at all');

			expect(errorCodeOf(response)).toBe('invalid_credentials');
			expect(await testApp.mailer.sent()).toEqual([]);
		});

		it('answers the same for an address with an account, and tells its owner, with no link', async () => {
			await testApp.signIn(BRUNO_EMAIL);

			const response = await changeEmail(ana, BRUNO_EMAIL);
			const email = await testApp.mailer.take(BRUNO_EMAIL, ACCOUNT_EMAIL_KIND.address_in_use);

			expect(response.statusCode).toBe(202);
			expect(email).not.toHaveProperty('token');
			expect(await emailOf(ana)).toBe(ANA_EMAIL);
		});

		it('does nothing for the address the account already has', async () => {
			expect((await changeEmail(ana, 'ANA@example.com')).statusCode).toBe(202);
			expect(await testApp.mailer.sent()).toEqual([]);
		});

		it('refuses the link once another account took the address in the meantime', async () => {
			await changeEmail(ana, NEW_EMAIL);

			const token = await testApp.mailer.takeToken(NEW_EMAIL, ACCOUNT_EMAIL_KIND.confirm_new_email);

			await testApp.signIn(NEW_EMAIL);

			expect(errorCodeOf(await confirmEmailChange(token))).toBe('account_link_invalid');
			expect(await emailOf(ana)).toBe(ANA_EMAIL);
		});

		it('takes the link once, and only the newest one', async () => {
			await changeEmail(ana, 'first@example.com');
			await testApp.deliverEvents();
			await changeEmail(ana, NEW_EMAIL);

			const older = await testApp.mailer.takeToken('first@example.com', ACCOUNT_EMAIL_KIND.confirm_new_email);
			const newer = await testApp.mailer.takeToken(NEW_EMAIL, ACCOUNT_EMAIL_KIND.confirm_new_email);

			expect(errorCodeOf(await confirmEmailChange(older))).toBe('account_link_invalid');
			expect((await confirmEmailChange(newer)).statusCode).toBe(200);
			expect(errorCodeOf(await confirmEmailChange(newer))).toBe('account_link_invalid');
		});

		it('stops working after an hour', async () => {
			await changeEmail(ana, NEW_EMAIL);

			const token = await testApp.mailer.takeToken(NEW_EMAIL, ACCOUNT_EMAIL_KIND.confirm_new_email);

			await testApp.database.pool.query(`update account_links set expires_at = now() - interval '1 second'`);

			expect(errorCodeOf(await confirmEmailChange(token))).toBe('account_link_invalid');
		});
	});

	describe('the demonstration', () => {
		it('has no password to change nor to type again', async () => {
			testApp = await rebuildWithDemo(testApp);

			const visit = await testApp.app.inject({ method: 'POST', url: API_PATHS.demo, headers: SAME_ORIGIN });
			const cookie = `${visit.cookies[0]?.name ?? ''}=${visit.cookies[0]?.value ?? ''}`;
			const demo: Person = { id: '', cookie, rootFolderId: '' };
			const demoActions = createApiActions(testApp);

			for (const [method, url, payload] of [
				['POST', API_PATHS.reauthenticate, { password: TEST_PASSWORD }],
				['PUT', API_PATHS.mePassword, { currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD, language: 'en' }],
				['POST', API_PATHS.meEmail, { password: TEST_PASSWORD, email: NEW_EMAIL, language: 'en' }],
			] as const) {
				expect(errorCodeOf(await demoActions.send(demo, method, url, payload))).toBe('demo_restricted');
			}
		});
	});
});

async function rebuildWithDemo(previous: TestApp): Promise<TestApp> {
	await previous.close();

	return buildTestApp({}, undefined, { DEMO_MODE: 'true' });
}
