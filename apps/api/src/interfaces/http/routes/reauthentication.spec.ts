import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, REAUTHENTICATE_PARAM, WEB_ROUTES } from '@archeion/shared';

import { RECENT_SIGN_IN_SECONDS } from '../../../application/auth/sessionPolicy';
import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, readCookie, type TestApp } from '../../../test/buildTestApp';
import { SESSION_COOKIE, SIGN_IN_COOKIE } from '../cookies';

const ANA_EMAIL = 'ana@example.com';
const LONG_AGO_MS = (RECENT_SIGN_IN_SECONDS + 60) * 1000;

describe('actions that cannot be undone', () => {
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

	// As if the session had been opened a while ago and left open.
	async function ageSessions(): Promise<void> {
		const longAgo = 'now() - make_interval(secs => $1)';

		await testApp.database.pool.query(`update sessions set created_at = ${longAgo}, authenticated_at = ${longAgo}`, [LONG_AGO_MS / 1000]);
	}

	// Signs in again through `?reauthenticate=true`; answers where the callback sent the browser and its new session.
	async function signInAgain(typedAt: Date | null): Promise<{ readonly location: string; readonly cookie: string | null }> {
		const start = await testApp.app.inject({
			method: 'GET',
			url: `${API_PATHS.signIn}?${REAUTHENTICATE_PARAM}=true`,
			headers: { cookie: ana.cookie },
		});
		const state = new URL(start.headers.location ?? '').searchParams.get('state') ?? '';
		const code = testApp.identityProvider.issueCode({ subject: `subject-of-${ANA_EMAIL}`, email: ANA_EMAIL, authenticatedAt: typedAt });
		const cookie = `${SIGN_IN_COOKIE}=${readCookie(start, SIGN_IN_COOKIE)}; ${ana.cookie}`;
		const callback = await testApp.app.inject({ method: 'GET', url: API_PATHS.signInCallback, query: { code, state }, headers: { cookie } });
		const session = callback.cookies.find((candidate) => candidate.name === SESSION_COOKIE);

		return { location: String(callback.headers.location), cookie: session === undefined ? null : `${SESSION_COOKIE}=${session.value}` };
	}

	it('need a recent sign-in: an old session cannot delete the account nor end every session', async () => {
		await ageSessions();

		const deletion = await actions.send(ana, 'DELETE', API_PATHS.me, { confirmation: ANA_EMAIL });
		const everywhere = await actions.send(ana, 'POST', API_PATHS.signOutEverywhere);

		expect(deletion.statusCode).toBe(401);
		expect(errorCodeOf(deletion)).toBe('reauthentication_required');
		expect(errorCodeOf(everywhere)).toBe('reauthentication_required');
		expect((await actions.send(ana, 'GET', API_PATHS.me)).statusCode).toBe(200);
	});

	it('go through after signing in again, which comes back to the account page', async () => {
		await ageSessions();

		const again = await signInAgain(new Date());

		expect(again.location).toBe(WEB_ROUTES.account);
		expect(again.cookie).not.toBeNull();

		const renewed: Person = { ...ana, cookie: again.cookie ?? '' };

		expect((await actions.send(renewed, 'DELETE', API_PATHS.me, { confirmation: ANA_EMAIL })).statusCode).toBe(200);
	});

	// A plain sign-in answered by the provider's own session, as after signing out on a shared
	// computer: the session is new, but nobody typed a password for it.
	it('are refused to a new session whose credentials the provider says were typed long ago', async () => {
		const cookie = await testApp.signIn(ANA_EMAIL, new Date(Date.now() - LONG_AGO_MS));
		const silent: Person = { ...ana, cookie };

		const deletion = await actions.send(silent, 'DELETE', API_PATHS.me, { confirmation: ANA_EMAIL });
		const everywhere = await actions.send(silent, 'POST', API_PATHS.signOutEverywhere);

		expect(deletion.statusCode).toBe(401);
		expect(errorCodeOf(deletion)).toBe('reauthentication_required');
		expect(errorCodeOf(everywhere)).toBe('reauthentication_required');
	});

	it('are refused to a new session whose provider does not say when the credentials were typed', async () => {
		const cookie = await testApp.signIn(ANA_EMAIL, null);
		const deletion = await actions.send({ ...ana, cookie }, 'DELETE', API_PATHS.me, { confirmation: ANA_EMAIL });

		expect(errorCodeOf(deletion)).toBe('reauthentication_required');
	});

	// Without it the provider may have answered from its own session, asking for nothing.
	it('refuse a sign-in again whose provider does not say when the credentials were typed', async () => {
		const again = await signInAgain(null);

		expect(again.location.startsWith(WEB_ROUTES.signIn)).toBe(true);
		expect(again.cookie).toBeNull();
	});

	it('refuse a sign-in again whose credentials the provider says were typed long ago', async () => {
		const again = await signInAgain(new Date(Date.now() - LONG_AGO_MS));

		expect(again.location.startsWith(WEB_ROUTES.signIn)).toBe(true);
		expect(again.cookie).toBeNull();
	});
});
