import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import { RECENT_SIGN_IN_SECONDS } from '../../../application/auth/sessionPolicy';
import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, SAME_ORIGIN, TEST_PASSWORD, type TestApp } from '../../../test/buildTestApp';

const ANA_EMAIL = 'ana@example.com';
const LONG_AGO_MS = (RECENT_SIGN_IN_SECONDS + 60) * 1000;
const WRONG_PER_ACCOUNT_AND_ADDRESS = 10;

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

		await testApp.database.pool.query(`update sessions set created_at = ${longAgo}, authenticated_at = ${longAgo}`, [
			LONG_AGO_MS / 1000,
		]);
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

	it('go through once the password is typed again, in the same session', async () => {
		await ageSessions();

		const again = await actions.send(ana, 'POST', API_PATHS.reauthenticate, { password: TEST_PASSWORD });

		expect(again.statusCode).toBe(204);
		expect(again.cookies).toEqual([]);
		expect((await actions.send(ana, 'DELETE', API_PATHS.me, { confirmation: ANA_EMAIL })).statusCode).toBe(204);
	});

	it('stay closed after a wrong password, which leaves the session as it was', async () => {
		await ageSessions();

		const wrong = await actions.send(ana, 'POST', API_PATHS.reauthenticate, { password: 'not the password at all' });

		expect(wrong.statusCode).toBe(401);
		// Not `unauthorized`: the web would take that for a session that ended.
		expect(errorCodeOf(wrong)).toBe('invalid_credentials');
		expect(errorCodeOf(await actions.send(ana, 'POST', API_PATHS.signOutEverywhere))).toBe('reauthentication_required');
		expect((await actions.send(ana, 'GET', API_PATHS.me)).statusCode).toBe(200);
	});

	it('count the wrong passwords typed again with the sign-in’s, so a session left open is no way to guess', async () => {
		for (const _try of Array.from({ length: WRONG_PER_ACCOUNT_AND_ADDRESS })) {
			await actions.send(ana, 'POST', API_PATHS.reauthenticate, { password: 'not the password at all' });
		}

		const held = await actions.send(ana, 'POST', API_PATHS.reauthenticate, { password: TEST_PASSWORD });
		const payload = { email: ANA_EMAIL, password: TEST_PASSWORD };
		const signIn = await testApp.app.inject({ method: 'POST', url: API_PATHS.signIn, headers: SAME_ORIGIN, payload });

		expect(held.statusCode).toBe(429);
		expect(signIn.statusCode).toBe(429);
	});

	it('are refused to a session whose password was typed long ago, however new the session', async () => {
		const cookie = await testApp.signIn(ANA_EMAIL, new Date(Date.now() - LONG_AGO_MS));
		const stale: Person = { ...ana, cookie };

		const deletion = await actions.send(stale, 'DELETE', API_PATHS.me, { confirmation: ANA_EMAIL });
		const everywhere = await actions.send(stale, 'POST', API_PATHS.signOutEverywhere);

		expect(deletion.statusCode).toBe(401);
		expect(errorCodeOf(deletion)).toBe('reauthentication_required');
		expect(errorCodeOf(everywhere)).toBe('reauthentication_required');
	});

	it('are refused to a session no password ever opened', async () => {
		const cookie = await testApp.signIn(ANA_EMAIL, null);
		const deletion = await actions.send({ ...ana, cookie }, 'DELETE', API_PATHS.me, { confirmation: ANA_EMAIL });

		expect(errorCodeOf(deletion)).toBe('reauthentication_required');
	});

	it('ask for the password in its own field, within limits', async () => {
		const empty = await actions.send(ana, 'POST', API_PATHS.reauthenticate, { password: '' });
		const tooLong = await actions.send(ana, 'POST', API_PATHS.reauthenticate, { password: 'x'.repeat(129) });

		expect(errorCodeOf(empty)).toBe('validation_failed');
		expect(errorCodeOf(tooLong)).toBe('validation_failed');
	});
});
