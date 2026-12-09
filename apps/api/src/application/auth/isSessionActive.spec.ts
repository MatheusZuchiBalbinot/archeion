import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildRepositories } from '../../composition/repositories';
import { createDatabase } from '../../infrastructure/database/database';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { buildIsSessionActive, type IsSessionActive } from './isSessionActive';
import { SESSION_IDLE_TIMEOUT_SECONDS, SESSION_TOUCH_INTERVAL_SECONDS } from './sessionPolicy';

describe('isSessionActive', () => {
	let testApp: TestApp;
	let isSessionActive: IsSessionActive;
	let sessionToken: string;

	beforeEach(async () => {
		testApp = await buildTestApp();
		isSessionActive = buildIsSessionActive(buildRepositories(createDatabase(testApp.database.pool)).sessions);

		const [, token] = (await testApp.signIn('ana@example.com')).split('=');

		sessionToken = token ?? '';
	});

	afterEach(async () => {
		await testApp.close();
	});

	async function lastSeenSecondsAgo(): Promise<number> {
		const result = await testApp.database.pool.query<{ seconds: number }>(
			`select extract(epoch from now() - last_seen_at)::float8 as seconds from sessions`,
		);

		return result.rows[0]?.seconds ?? 0;
	}

	async function lastSeen(secondsAgo: number): Promise<void> {
		await testApp.database.pool.query('update sessions set last_seen_at = now() - make_interval(secs => $1)', [
			secondsAgo,
		]);
	}

	it('answers yes for a session in use, without counting the question as activity', async () => {
		const secondsAgo = SESSION_TOUCH_INTERVAL_SECONDS * 2;

		await lastSeen(secondsAgo);

		expect(await isSessionActive(sessionToken)).toBe(true);
		expect(await lastSeenSecondsAgo()).toBeGreaterThanOrEqual(secondsAgo);
	});

	it('answers no for a session idle past its timeout, or signed out', async () => {
		await lastSeen(SESSION_IDLE_TIMEOUT_SECONDS + 1);

		expect(await isSessionActive(sessionToken)).toBe(false);

		await lastSeen(0);
		await testApp.database.pool.query('update sessions set revoked_at = now()');

		expect(await isSessionActive(sessionToken)).toBe(false);
	});
});
