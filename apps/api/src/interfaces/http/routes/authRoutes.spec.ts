import type { LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { accountAddressSchema, API_PATHS, errorResponseSchema, meResponseSchema } from '@archeion/shared';

import { ACCOUNT_EMAIL_KIND } from '../../../constants/archeion';
import { DEMO_EMAIL } from '../../../domain/users/demoAccount';
import { createDatabase } from '../../../infrastructure/database/database';
import { createAccountRepository } from '../../../infrastructure/database/drizzleAccountRepository';
import { errorCodeOf } from '../../../test/apiActions';
import { buildTestApp, readCookie, SAME_ORIGIN, TEST_PASSWORD, type TestApp } from '../../../test/buildTestApp';
import { SESSION_COOKIE } from '../cookies';

const ANA_EMAIL = 'ana@example.com';
const CHOSEN_PASSWORD = 'correct horse battery staple';
const OTHER_PASSWORD = 'a different long passphrase';
const SEVEN_DAYS_IN_SECONDS = 604_800;
const HOME_ADDRESS = '198.51.100.23';
const OTHER_ADDRESS = '203.0.113.9';
const WRONG_PER_ACCOUNT_AND_ADDRESS = 10;

type Sent = {
	readonly cookie?: string;
	readonly remoteAddress?: string;
};

describe('signing up, in and out', () => {
	let testApp: TestApp;

	beforeEach(async () => {
		testApp = await buildTestApp();
	});

	afterEach(async () => {
		await testApp.close();
	});

	function post(url: string, payload: object, sent: Sent = {}): Promise<LightMyRequestResponse> {
		const headers = sent.cookie === undefined ? SAME_ORIGIN : { ...SAME_ORIGIN, cookie: sent.cookie };

		return testApp.app.inject({ method: 'POST', url, payload, headers, remoteAddress: sent.remoteAddress });
	}

	function signUp(email: string, password: string, sent: Sent = {}): Promise<LightMyRequestResponse> {
		return post(API_PATHS.signUp, { email, password, language: 'pt-BR' }, sent);
	}

	function signIn(email: string, password: string, sent: Sent = {}): Promise<LightMyRequestResponse> {
		return post(API_PATHS.signIn, { email, password }, sent);
	}

	function confirm(token: string): Promise<LightMyRequestResponse> {
		return post(API_PATHS.emailVerification, { token });
	}

	function cookieOf(response: LightMyRequestResponse): string {
		return `${SESSION_COOKIE}=${readCookie(response, SESSION_COOKIE)}`;
	}

	async function getMe(cookie: string | undefined): Promise<LightMyRequestResponse> {
		const headers = cookie === undefined ? {} : { cookie };

		return testApp.app.inject({ method: 'GET', url: API_PATHS.me, headers });
	}

	async function countAuditEvents(action: string): Promise<number> {
		const result = await testApp.database.pool.query(
			'select count(*)::int as total from audit_events where action = $1',
			[action],
		);

		return Number(result.rows[0]?.total);
	}

	async function signUpAndConfirm(email: string, password: string): Promise<void> {
		expect((await signUp(email, password)).statusCode).toBe(202);
		expect((await confirm(await testApp.mailer.takeToken(email, ACCOUNT_EMAIL_KIND.confirm_email))).statusCode).toBe(
			200,
		);
	}

	describe('sign-up', () => {
		it('emails a link and opens no account until it is used', async () => {
			const response = await signUp(ANA_EMAIL, CHOSEN_PASSWORD);
			const token = await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.confirm_email);

			expect(response.statusCode).toBe(202);
			expect(errorCodeOf(await signIn(ANA_EMAIL, CHOSEN_PASSWORD))).toBe('invalid_credentials');

			const confirmation = await confirm(token);

			expect(confirmation.statusCode).toBe(200);
			expect(accountAddressSchema.parse(confirmation.json())).toEqual({ email: ANA_EMAIL });
			// Confirming opens no session: whoever clicked signs in with the password like anyone.
			expect(confirmation.cookies.some((cookie) => cookie.name === SESSION_COOKIE)).toBe(false);

			const signedIn = await signIn(ANA_EMAIL, CHOSEN_PASSWORD);
			const me = meResponseSchema.parse((await getMe(cookieOf(signedIn))).json());

			expect(signedIn.statusCode).toBe(204);
			expect(me.email).toBe(ANA_EMAIL);
			expect(await countAuditEvents('account_created')).toBe(1);
		});

		it('keeps the address in lower case: two spellings are one account', async () => {
			await signUp('Ana@Example.COM', CHOSEN_PASSWORD);
			await confirm(await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.confirm_email));

			expect((await signIn('ANA@example.com', CHOSEN_PASSWORD)).statusCode).toBe(204);
		});

		it('gives the new account a root folder, and only that', async () => {
			await signUpAndConfirm(ANA_EMAIL, CHOSEN_PASSWORD);

			const me = meResponseSchema.parse((await getMe(cookieOf(await signIn(ANA_EMAIL, CHOSEN_PASSWORD)))).json());
			const result = await testApp.database.pool.query('select id, parent_id, name from nodes where owner_id = $1', [
				me.id,
			]);

			expect(result.rows).toEqual([{ id: me.rootFolderId, parent_id: null, name: '' }]);
		});

		it('answers the same for an address with an account, and tells its owner instead of opening anything', async () => {
			await testApp.signIn(ANA_EMAIL);

			const response = await signUp(ANA_EMAIL, CHOSEN_PASSWORD);
			const email = await testApp.mailer.take(ANA_EMAIL, ACCOUNT_EMAIL_KIND.address_in_use);

			expect(response.statusCode).toBe(202);
			expect(email).not.toHaveProperty('token');
			expect((await signIn(ANA_EMAIL, TEST_PASSWORD)).statusCode).toBe(204);
			expect(errorCodeOf(await signIn(ANA_EMAIL, CHOSEN_PASSWORD))).toBe('invalid_credentials');
		});

		it('sends a new link when signing up again before confirming, and opening one voids the others', async () => {
			await signUp(ANA_EMAIL, CHOSEN_PASSWORD);
			await signUp(ANA_EMAIL, OTHER_PASSWORD);

			const first = await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.confirm_email);
			const second = await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.confirm_email);

			expect((await confirm(second)).statusCode).toBe(200);
			expect(errorCodeOf(await confirm(first))).toBe('account_link_invalid');
			// Each link carries the password chosen with it.
			expect((await signIn(ANA_EMAIL, OTHER_PASSWORD)).statusCode).toBe(204);
			expect(errorCodeOf(await signIn(ANA_EMAIL, CHOSEN_PASSWORD))).toBe('invalid_credentials');
		});

		it.each([
			['one of the common ones', 'password1234'],
			['one character over and over', 'aaaaaaaaaaaaaaa'],
			['the name of the address', 'ana.souza-forever-and-ever'],
		])('refuses a password that is %s, before any email', async (_case, password) => {
			const response = await signUp('ana.souza@example.com', password);

			expect(response.statusCode).toBe(400);
			expect(errorCodeOf(response)).toBe('password_too_weak');
			expect(await testApp.mailer.sent()).toEqual([]);
		});

		it.each([
			['a password too short', { email: ANA_EMAIL, password: 'short', language: 'en' }],
			['a password too long', { email: ANA_EMAIL, password: 'x'.repeat(129), language: 'en' }],
			['an address that is not one', { email: 'ana', password: CHOSEN_PASSWORD, language: 'en' }],
			[
				'an address with spaces around it, which the browser trims',
				{ email: ' ana@example.com ', password: CHOSEN_PASSWORD, language: 'en' },
			],
			['a language the app does not speak', { email: ANA_EMAIL, password: CHOSEN_PASSWORD, language: 'fr' }],
		])('refuses %s', async (_case, payload) => {
			const response = await post(API_PATHS.signUp, payload);

			expect(response.statusCode).toBe(400);
			expect(errorCodeOf(response)).toBe('validation_failed');
		});

		it('sends a few sign-ups a while from one address, not a script’s', async () => {
			const statuses: Array<number> = [];

			for (const index of [1, 2, 3, 4, 5, 6]) {
				statuses.push(
					(await signUp(`person${String(index)}@example.com`, CHOSEN_PASSWORD, { remoteAddress: HOME_ADDRESS }))
						.statusCode,
				);
			}

			expect(statuses).toEqual([202, 202, 202, 202, 202, 429]);
			expect((await signUp('person7@example.com', CHOSEN_PASSWORD, { remoteAddress: OTHER_ADDRESS })).statusCode).toBe(
				202,
			);
		});
	});

	describe('the confirmation link', () => {
		it('works once', async () => {
			await signUp(ANA_EMAIL, CHOSEN_PASSWORD);

			const token = await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.confirm_email);

			expect((await confirm(token)).statusCode).toBe(200);
			expect(errorCodeOf(await confirm(token))).toBe('account_link_invalid');
		});

		it('stops working after a day', async () => {
			await signUp(ANA_EMAIL, CHOSEN_PASSWORD);

			const token = await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.confirm_email);

			await testApp.database.pool.query(`update account_links set expires_at = now() - interval '1 second'`);

			expect(errorCodeOf(await confirm(token))).toBe('account_link_invalid');
			expect(errorCodeOf(await signIn(ANA_EMAIL, CHOSEN_PASSWORD))).toBe('invalid_credentials');
		});

		// The worker may send an email twice (it stopped after sending, before the queue heard of it).
		it('works only from the newest email when the same one is sent again', async () => {
			await signUp(ANA_EMAIL, CHOSEN_PASSWORD);

			const delivery = await testApp.database.pool.query<{ event_id: string }>('select event_id from event_deliveries');
			const firstToken = await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.confirm_email);

			await testApp.database.pool.query(
				`insert into event_deliveries (event_id, consumer) values ($1, 'account_email')`,
				[delivery.rows[0]?.event_id],
			);

			const secondToken = await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.confirm_email);

			expect(secondToken).not.toBe(firstToken);
			expect(errorCodeOf(await confirm(firstToken))).toBe('account_link_invalid');
			expect((await confirm(secondToken)).statusCode).toBe(200);
		});

		it('keeps only the digest of the token', async () => {
			await signUp(ANA_EMAIL, CHOSEN_PASSWORD);

			const token = await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.confirm_email);
			const stored = await testApp.database.pool.query<{ token_hash: string }>('select token_hash from account_links');

			expect(stored.rows).toHaveLength(1);
			expect(stored.rows[0]?.token_hash).not.toContain(token);
		});

		it.each(['not-a-token', 'x'.repeat(128)])('refuses a token nobody was sent', async (token) => {
			const response = await confirm(token);

			expect(response.statusCode).toBe(400);
			expect(errorCodeOf(response)).toBe('account_link_invalid');
		});

		it('refuses a token of another purpose', async () => {
			await testApp.signIn(ANA_EMAIL);
			await post(API_PATHS.passwordResetRequest, { email: ANA_EMAIL, language: 'en' });

			const resetToken = await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.reset_password);

			expect(errorCodeOf(await confirm(resetToken))).toBe('account_link_invalid');
			expect(
				(await post(API_PATHS.passwordReset, { token: resetToken, password: OTHER_PASSWORD, language: 'en' }))
					.statusCode,
			).toBe(200);
		});
	});

	describe('sign-in', () => {
		it('hands out a Strict host-only session cookie on the right password', async () => {
			await testApp.signIn(ANA_EMAIL);

			const response = await signIn(ANA_EMAIL, TEST_PASSWORD);
			const sessionCookie = response.cookies.find((candidate) => candidate.name === SESSION_COOKIE);

			expect(response.statusCode).toBe(204);
			expect(sessionCookie).toMatchObject({
				httpOnly: true,
				secure: true,
				sameSite: 'Strict',
				path: '/',
				maxAge: SEVEN_DAYS_IN_SECONDS,
			});
			expect((await getMe(cookieOf(response))).statusCode).toBe(200);
		});

		it('refuses a wrong password, an unknown address and one never confirmed alike', async () => {
			await testApp.signIn(ANA_EMAIL);
			await signUp('bruno@example.com', CHOSEN_PASSWORD);

			const responses = [
				await signIn(ANA_EMAIL, CHOSEN_PASSWORD),
				await signIn('nobody@example.com', CHOSEN_PASSWORD),
				await signIn('bruno@example.com', CHOSEN_PASSWORD),
			];

			expect(responses.map((response) => response.statusCode)).toEqual([401, 401, 401]);
			expect(new Set(responses.map((response) => response.body)).size).toBe(1);
			expect(responses.every((response) => response.cookies.length === 0)).toBe(true);
		});

		it('refuses the demonstration account, which has no password', async () => {
			await createAccountRepository(createDatabase(testApp.database.pool)).findOrCreateDemo();

			expect(errorCodeOf(await signIn(DEMO_EMAIL, CHOSEN_PASSWORD))).toBe('invalid_credentials');
		});

		it('keeps each failure in the trail with only the network it came from', async () => {
			await signIn('nobody@example.com', CHOSEN_PASSWORD, { remoteAddress: HOME_ADDRESS });

			const rows = await testApp.database.pool.query(
				'select actor_id, client_network from audit_events where action = $1',
				['sign_in_failed'],
			);

			expect(rows.rows).toEqual([{ actor_id: null, client_network: '198.51.100.0/24' }]);
		});

		it('records a sign-in, and drops the browser’s previous session', async () => {
			const previous = await testApp.signIn(ANA_EMAIL);
			const again = await signIn(ANA_EMAIL, TEST_PASSWORD, { cookie: previous });

			expect(again.statusCode).toBe(204);
			expect((await getMe(previous)).statusCode).toBe(401);
			expect((await getMe(cookieOf(again))).statusCode).toBe(200);
			expect(await countAuditEvents('sign_in')).toBe(2);
		});

		it('holds back an account guessed from one address, the right password too, and lets the person in from another', async () => {
			await testApp.signIn(ANA_EMAIL);

			for (const _try of Array.from({ length: WRONG_PER_ACCOUNT_AND_ADDRESS })) {
				expect(errorCodeOf(await signIn(ANA_EMAIL, CHOSEN_PASSWORD, { remoteAddress: HOME_ADDRESS }))).toBe(
					'invalid_credentials',
				);
			}

			const held = await signIn(ANA_EMAIL, TEST_PASSWORD, { remoteAddress: HOME_ADDRESS });

			expect(held.statusCode).toBe(429);
			expect(errorCodeOf(held)).toBe('rate_limited');
			expect((await signIn(ANA_EMAIL, TEST_PASSWORD, { remoteAddress: OTHER_ADDRESS })).statusCode).toBe(204);
		});

		it('counts the wrong passwords sent at once, none passing the check before the others are counted', async () => {
			await testApp.signIn(ANA_EMAIL);

			const burst = Array.from({ length: WRONG_PER_ACCOUNT_AND_ADDRESS + 3 }, () =>
				signIn(ANA_EMAIL, CHOSEN_PASSWORD, { remoteAddress: HOME_ADDRESS }),
			);
			const statuses = (await Promise.all(burst)).map((response) => response.statusCode);

			expect(statuses.filter((status) => status === 401)).toHaveLength(WRONG_PER_ACCOUNT_AND_ADDRESS);
			expect(statuses.filter((status) => status === 429)).toHaveLength(3);
		});

		it('lets the person back in from the same address after choosing a new password through the email', async () => {
			await testApp.signIn(ANA_EMAIL);

			for (const _try of Array.from({ length: WRONG_PER_ACCOUNT_AND_ADDRESS })) {
				await signIn(ANA_EMAIL, CHOSEN_PASSWORD, { remoteAddress: HOME_ADDRESS });
			}

			await post(
				API_PATHS.passwordResetRequest,
				{ email: ANA_EMAIL, language: 'pt-BR' },
				{ remoteAddress: HOME_ADDRESS },
			);

			const token = await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.reset_password);

			await post(
				API_PATHS.passwordReset,
				{ token, password: OTHER_PASSWORD, language: 'pt-BR' },
				{ remoteAddress: HOME_ADDRESS },
			);

			expect((await signIn(ANA_EMAIL, OTHER_PASSWORD, { remoteAddress: HOME_ADDRESS })).statusCode).toBe(204);
		});

		it('keeps the wrong passwords counted by digest only: neither the address nor the email reach the table', async () => {
			await signIn(ANA_EMAIL, CHOSEN_PASSWORD, { remoteAddress: HOME_ADDRESS });

			const rows = await testApp.database.pool.query<{ key_hash: string }>(
				'select key_hash from failed_password_tries',
			);
			const keys = rows.rows.map((row) => row.key_hash).join(' ');

			expect(rows.rows).toHaveLength(3);
			expect(keys).not.toContain(ANA_EMAIL);
			expect(keys).not.toContain(HOME_ADDRESS);
		});

		it('answers 401 without a session cookie or with an unknown one', async () => {
			const withoutCookie = await getMe(undefined);
			const withUnknown = await getMe(`${SESSION_COOKIE}=not-a-real-session`);

			expect(withoutCookie.statusCode).toBe(401);
			expect(errorResponseSchema.parse(withoutCookie.json()).error.code).toBe('unauthorized');
			expect(withUnknown.statusCode).toBe(401);
		});
	});

	describe('a new password through the email', () => {
		function requestReset(email: string): Promise<LightMyRequestResponse> {
			return post(API_PATHS.passwordResetRequest, { email, language: 'en' });
		}

		function reset(token: string, password: string): Promise<LightMyRequestResponse> {
			return post(API_PATHS.passwordReset, { token, password, language: 'en' });
		}

		it('takes the new password, ends every session, and the old password no longer opens the account', async () => {
			const laptop = await testApp.signIn(ANA_EMAIL);
			const phone = await signIn(ANA_EMAIL, TEST_PASSWORD);

			expect((await requestReset(ANA_EMAIL)).statusCode).toBe(202);

			const token = await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.reset_password);
			const response = await reset(token, OTHER_PASSWORD);

			expect(response.statusCode).toBe(200);
			expect(accountAddressSchema.parse(response.json())).toEqual({ email: ANA_EMAIL });
			expect((await getMe(laptop)).statusCode).toBe(401);
			expect((await getMe(cookieOf(phone))).statusCode).toBe(401);
			expect(errorCodeOf(await signIn(ANA_EMAIL, TEST_PASSWORD))).toBe('invalid_credentials');
			expect((await signIn(ANA_EMAIL, OTHER_PASSWORD)).statusCode).toBe(204);
			expect(await countAuditEvents('password_reset')).toBe(1);
		});

		it('tells the account’s address that the password changed', async () => {
			await testApp.signIn(ANA_EMAIL);
			await requestReset(ANA_EMAIL);
			await reset(await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.reset_password), OTHER_PASSWORD);

			const notice = await testApp.mailer.take(ANA_EMAIL, ACCOUNT_EMAIL_KIND.password_changed);

			expect(notice).toEqual({ kind: ACCOUNT_EMAIL_KIND.password_changed, to: ANA_EMAIL, language: 'en' });
		});

		it('answers the same for an address with no account, and sends nothing', async () => {
			const response = await requestReset('nobody@example.com');

			expect(response.statusCode).toBe(202);
			expect(await testApp.mailer.sent()).toEqual([]);
		});

		it('sends nothing for the demonstration, which has no password to change', async () => {
			await createAccountRepository(createDatabase(testApp.database.pool)).findOrCreateDemo();

			expect((await requestReset(DEMO_EMAIL)).statusCode).toBe(202);
			expect(await testApp.mailer.sent()).toEqual([]);
		});

		it('works once, and the newest link replaces the ones before it', async () => {
			await testApp.signIn(ANA_EMAIL);
			await requestReset(ANA_EMAIL);
			await testApp.deliverEvents();
			await requestReset(ANA_EMAIL);

			const older = await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.reset_password);
			const newer = await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.reset_password);

			expect(errorCodeOf(await reset(older, OTHER_PASSWORD))).toBe('account_link_invalid');
			expect((await reset(newer, OTHER_PASSWORD)).statusCode).toBe(200);
			expect(errorCodeOf(await reset(newer, CHOSEN_PASSWORD))).toBe('account_link_invalid');
		});

		it('sends only the newest link when asked again before the first email went out', async () => {
			await testApp.signIn(ANA_EMAIL);
			await requestReset(ANA_EMAIL);
			await requestReset(ANA_EMAIL);

			const emails = await testApp.mailer.sent();

			expect(emails.filter((email) => email.kind === ACCOUNT_EMAIL_KIND.reset_password)).toHaveLength(1);
		});

		it('stops working after half an hour', async () => {
			await testApp.signIn(ANA_EMAIL);
			await requestReset(ANA_EMAIL);

			const token = await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.reset_password);

			await testApp.database.pool.query(`update account_links set expires_at = now() - interval '1 second'`);

			expect(errorCodeOf(await reset(token, OTHER_PASSWORD))).toBe('account_link_invalid');
		});

		it('refuses a weak password and keeps the link for a better one', async () => {
			await testApp.signIn(ANA_EMAIL);
			await requestReset(ANA_EMAIL);

			const token = await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.reset_password);

			expect(errorCodeOf(await reset(token, 'password1234'))).toBe('password_too_weak');
			expect((await reset(token, OTHER_PASSWORD)).statusCode).toBe(200);
		});

		it('confirms an address that never was, for a person who lost the first email', async () => {
			await signUp(ANA_EMAIL, CHOSEN_PASSWORD);
			await requestReset(ANA_EMAIL);

			const confirmToken = await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.confirm_email);
			const resetToken = await testApp.mailer.takeToken(ANA_EMAIL, ACCOUNT_EMAIL_KIND.reset_password);

			expect((await reset(resetToken, OTHER_PASSWORD)).statusCode).toBe(200);
			expect((await signIn(ANA_EMAIL, OTHER_PASSWORD)).statusCode).toBe(204);
			// The first link would bring back the password chosen at sign-up: it no longer works.
			expect(errorCodeOf(await confirm(confirmToken))).toBe('account_link_invalid');
			expect(await countAuditEvents('account_created')).toBe(1);
		});
	});

	describe('sign-out', () => {
		it('ends the session, clears the cookie and records both events', async () => {
			const cookie = await testApp.signIn(ANA_EMAIL);
			const signOut = await post(API_PATHS.signOut, {}, { cookie });
			const clearedCookie = signOut.cookies.find((candidate) => candidate.name === SESSION_COOKIE);

			expect(signOut.statusCode).toBe(204);
			expect(clearedCookie?.value).toBe('');
			expect((await getMe(cookie)).statusCode).toBe(401);
			expect(await countAuditEvents('sign_in')).toBe(1);
			expect(await countAuditEvents('sign_out')).toBe(1);
		});

		it('treats a second sign-out as a no-op', async () => {
			const cookie = await testApp.signIn(ANA_EMAIL);

			await post(API_PATHS.signOut, {}, { cookie });

			expect((await post(API_PATHS.signOut, {}, { cookie })).statusCode).toBe(204);
			expect(await countAuditEvents('sign_out')).toBe(1);
		});

		it('ends every session of the person with sign-out everywhere', async () => {
			const laptop = await testApp.signIn(ANA_EMAIL);
			const phone = await testApp.signIn(ANA_EMAIL);
			const response = await post(API_PATHS.signOutEverywhere, {}, { cookie: laptop });

			expect(response.statusCode).toBe(204);
			expect((await getMe(laptop)).statusCode).toBe(401);
			expect((await getMe(phone)).statusCode).toBe(401);
		});
	});

	describe('sessions', () => {
		it('refuses an expired session', async () => {
			const cookie = await testApp.signIn(ANA_EMAIL);

			await testApp.database.pool.query(`update sessions set expires_at = now() - interval '1 second'`);

			expect((await getMe(cookie)).statusCode).toBe(401);
		});

		it('refuses a session unused for more than a day', async () => {
			const cookie = await testApp.signIn(ANA_EMAIL);

			await testApp.database.pool.query(`update sessions set last_seen_at = now() - interval '25 hours'`);

			expect((await getMe(cookie)).statusCode).toBe(401);
		});

		it('records the use of a session that was not used for a while', async () => {
			const cookie = await testApp.signIn(ANA_EMAIL);

			await testApp.database.pool.query(`update sessions set last_seen_at = now() - interval '1 hour'`);
			await getMe(cookie);

			const result = await testApp.database.pool.query(
				`select last_seen_at > now() - interval '1 minute' as recent from sessions`,
			);

			expect(result.rows[0]?.recent).toBe(true);
		});
	});
});
