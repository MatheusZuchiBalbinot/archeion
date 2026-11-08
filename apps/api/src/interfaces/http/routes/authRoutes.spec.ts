import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, errorResponseSchema, meResponseSchema, RETURN_TO_PARAM } from '@archeion/shared';

import { buildTestApp, readCookie, SAME_ORIGIN, type TestApp } from '../../../test/buildTestApp';
import { FAKE_AUTHORIZATION_URL } from '../../../test/fakeIdentityProvider';
import { SESSION_COOKIE, SIGN_IN_COOKIE } from '../cookies';

const ANA = { subject: 'subject-of-ana@example.com', email: 'ana@example.com' };
const SIGN_IN_FAILED_LOCATION = '/sign-in?error=sign_in_failed';
const SEVEN_DAYS_IN_SECONDS = 604_800;

describe('sign-in and sessions', () => {
	let testApp: TestApp;

	beforeEach(async () => {
		testApp = await buildTestApp();
	});

	afterEach(async () => {
		await testApp.close();
	});

	async function startSignIn(query: Record<string, string> = {}): Promise<{ state: string; signInCookie: string }> {
		const response = await testApp.app.inject({ method: 'GET', url: API_PATHS.signIn, query });
		const state = new URL(response.headers.location ?? '').searchParams.get('state') ?? '';

		return { state, signInCookie: `${SIGN_IN_COOKIE}=${readCookie(response, SIGN_IN_COOKIE)}` };
	}

	async function getMe(cookie: string | undefined): Promise<{ statusCode: number; body: unknown }> {
		const headers = cookie === undefined ? {} : { cookie };
		const response = await testApp.app.inject({ method: 'GET', url: API_PATHS.me, headers });

		return { statusCode: response.statusCode, body: response.json() };
	}

	async function countAuditEvents(action: string): Promise<number> {
		const result = await testApp.database.pool.query('select count(*)::int as total from audit_events where action = $1', [action]);

		return Number(result.rows[0]?.total);
	}

	it('starts at the provider and keeps the pending sign-in in a Lax host-only cookie', async () => {
		const response = await testApp.app.inject({ method: 'GET', url: API_PATHS.signIn });
		const cookie = response.cookies.find((candidate) => candidate.name === SIGN_IN_COOKIE);

		expect(response.statusCode).toBe(302);
		expect(response.headers.location).toMatch(new RegExp(`^${FAKE_AUTHORIZATION_URL}`));
		expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax', path: '/' });
	});

	it('creates the account on the first sign-in and hands out a Strict host-only session cookie', async () => {
		const { state, signInCookie } = await startSignIn();
		const query = { code: testApp.identityProvider.issueCode(ANA), state };
		const callback = await testApp.app.inject({ method: 'GET', url: API_PATHS.signInCallback, query, headers: { cookie: signInCookie } });
		const sessionCookie = callback.cookies.find((candidate) => candidate.name === SESSION_COOKIE);
		const me = await getMe(`${SESSION_COOKIE}=${sessionCookie?.value}`);

		expect(callback.statusCode).toBe(302);
		expect(callback.headers.location).toBe('/');
		expect(sessionCookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Strict', path: '/', maxAge: SEVEN_DAYS_IN_SECONDS });
		expect(me.statusCode).toBe(200);
		expect(meResponseSchema.parse(me.body).email).toBe(ANA.email);
	});

	it('comes back to the page that sent the person to sign in, and only to a page of the app', async () => {
		async function landingAfter(next: string): Promise<string | undefined> {
			const { state, signInCookie } = await startSignIn({ [RETURN_TO_PARAM]: next });
			const query = { code: testApp.identityProvider.issueCode(ANA), state };
			const callback = await testApp.app.inject({ method: 'GET', url: API_PATHS.signInCallback, query, headers: { cookie: signInCookie } });

			return callback.headers.location;
		}

		expect(await landingAfter('/folders/01900000-0000-7000-8000-000000000002?preview=x')).toBe(
			'/folders/01900000-0000-7000-8000-000000000002?preview=x',
		);
		expect(await landingAfter('//evil.example/x')).toBe('/');
		expect(await landingAfter('https://evil.example')).toBe('/');
		expect(await landingAfter('/\\evil.example')).toBe('/');
	});

	it('gives the new account a root folder', async () => {
		const cookie = await testApp.signIn(ANA.email);
		const { id, rootFolderId } = meResponseSchema.parse((await getMe(cookie)).body);
		const result = await testApp.database.pool.query('select id, parent_id, name from nodes where owner_id = $1', [id]);

		expect(result.rows).toEqual([{ id: rootFolderId, parent_id: null, name: '' }]);
	});

	it('keeps one account and one root folder across sign-ins of the same person', async () => {
		const first = meResponseSchema.parse((await getMe(await testApp.signIn(ANA.email))).body);
		const second = meResponseSchema.parse((await getMe(await testApp.signIn(ANA.email))).body);

		expect(second).toEqual(first);
	});

	it('sends the person back to the sign-in page when the state does not match', async () => {
		const { signInCookie } = await startSignIn();
		const query = { code: testApp.identityProvider.issueCode(ANA), state: 'forged-state' };
		const callback = await testApp.app.inject({ method: 'GET', url: API_PATHS.signInCallback, query, headers: { cookie: signInCookie } });

		expect(callback.headers.location).toBe(SIGN_IN_FAILED_LOCATION);
		expect(callback.cookies.some((candidate) => candidate.name === SESSION_COOKIE)).toBe(false);
	});

	it('keeps a sign-in that did not check out in the trail, with only the network it came from', async () => {
		const { signInCookie } = await startSignIn();
		const query = { code: 'unknown-code', state: 'forged-state' };

		await testApp.app.inject({
			method: 'GET',
			url: API_PATHS.signInCallback,
			query,
			headers: { cookie: signInCookie },
			remoteAddress: '198.51.100.23',
		});

		const rows = await testApp.database.pool.query('select actor_id, client_network from audit_events where action = $1', ['sign_in_failed']);

		expect(rows.rows).toEqual([{ actor_id: null, client_network: '198.51.100.0/24' }]);
	});

	it('sends the person back to the sign-in page when the sign-in cookie is missing', async () => {
		const { state } = await startSignIn();
		const query = { code: testApp.identityProvider.issueCode(ANA), state };
		const callback = await testApp.app.inject({ method: 'GET', url: API_PATHS.signInCallback, query });

		expect(callback.headers.location).toBe(SIGN_IN_FAILED_LOCATION);
	});

	it('refuses a code that was already used', async () => {
		const { state, signInCookie } = await startSignIn();
		const query = { code: testApp.identityProvider.issueCode(ANA), state };
		const callbackRequest = { method: 'GET' as const, url: API_PATHS.signInCallback, query, headers: { cookie: signInCookie } };

		await testApp.app.inject(callbackRequest);

		const replay = await testApp.app.inject(callbackRequest);

		expect(replay.headers.location).toBe(SIGN_IN_FAILED_LOCATION);
	});

	it('answers 401 without a session cookie or with an unknown one', async () => {
		const withoutCookie = await getMe(undefined);
		const withUnknown = await getMe(`${SESSION_COOKIE}=not-a-real-session`);

		expect(withoutCookie.statusCode).toBe(401);
		expect(errorResponseSchema.parse(withoutCookie.body).error.code).toBe('unauthorized');
		expect(withUnknown.statusCode).toBe(401);
	});

	it('ends the session on sign-out, clears the cookie and records both events', async () => {
		const cookie = await testApp.signIn(ANA.email);
		const signOut = await testApp.app.inject({ method: 'POST', url: API_PATHS.signOut, headers: { ...SAME_ORIGIN, cookie } });
		const clearedCookie = signOut.cookies.find((candidate) => candidate.name === SESSION_COOKIE);

		expect(signOut.statusCode).toBe(200);
		expect(signOut.json()).toEqual({ logoutUrl: null });
		expect(clearedCookie?.value).toBe('');
		expect((await getMe(cookie)).statusCode).toBe(401);
		expect(await countAuditEvents('sign_in')).toBe(1);
		expect(await countAuditEvents('sign_out')).toBe(1);
	});

	it('treats a second sign-out as a no-op', async () => {
		const cookie = await testApp.signIn(ANA.email);
		const request = { method: 'POST' as const, url: API_PATHS.signOut, headers: { ...SAME_ORIGIN, cookie } };

		await testApp.app.inject(request);

		const again = await testApp.app.inject(request);

		expect(again.statusCode).toBe(200);
		expect(await countAuditEvents('sign_out')).toBe(1);
	});

	it('ends every session of the person with sign-out everywhere', async () => {
		const laptop = await testApp.signIn(ANA.email);
		const phone = await testApp.signIn(ANA.email);
		const response = await testApp.app.inject({ method: 'POST', url: API_PATHS.signOutEverywhere, headers: { ...SAME_ORIGIN, cookie: laptop } });

		expect(response.statusCode).toBe(200);
		expect((await getMe(laptop)).statusCode).toBe(401);
		expect((await getMe(phone)).statusCode).toBe(401);
	});

	it('drops the browser previous session when it signs in again', async () => {
		const previous = await testApp.signIn(ANA.email);
		const { state, signInCookie } = await startSignIn();
		const query = { code: testApp.identityProvider.issueCode(ANA), state };
		const headers = { cookie: `${signInCookie}; ${previous}` };

		await testApp.app.inject({ method: 'GET', url: API_PATHS.signInCallback, query, headers });

		expect((await getMe(previous)).statusCode).toBe(401);
	});

	it('refuses an expired session', async () => {
		const cookie = await testApp.signIn(ANA.email);

		await testApp.database.pool.query(`update sessions set expires_at = now() - interval '1 second'`);

		expect((await getMe(cookie)).statusCode).toBe(401);
	});

	it('refuses a session unused for more than a day', async () => {
		const cookie = await testApp.signIn(ANA.email);

		await testApp.database.pool.query(`update sessions set last_seen_at = now() - interval '25 hours'`);

		expect((await getMe(cookie)).statusCode).toBe(401);
	});

	it('records the use of a session that was not used for a while', async () => {
		const cookie = await testApp.signIn(ANA.email);

		await testApp.database.pool.query(`update sessions set last_seen_at = now() - interval '1 hour'`);
		await getMe(cookie);

		const result = await testApp.database.pool.query(`select last_seen_at > now() - interval '1 minute' as recent from sessions`);

		expect(result.rows[0]?.recent).toBe(true);
	});
});
