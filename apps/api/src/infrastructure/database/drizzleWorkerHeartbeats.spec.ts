import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { createDatabase } from './database';
import { createWorkerHeartbeats } from './drizzleWorkerHeartbeats';

describe('worker heartbeats', () => {
	let testApp: TestApp;

	beforeEach(async () => {
		testApp = await buildTestApp();
	});

	afterEach(async () => {
		await testApp.close();
	});

	it('knows no beat before the worker ever ran, then the latest one, by the database clock', async () => {
		const heartbeats = createWorkerHeartbeats(createDatabase(testApp.database.pool));

		expect(await heartbeats.lastBeatAt()).toBeNull();

		await heartbeats.record();
		await testApp.database.pool.query(`update worker_heartbeats set beat_at = now() - interval '1 hour'`);
		await heartbeats.record();

		const lastBeatAt = await heartbeats.lastBeatAt();
		const rows = await testApp.database.pool.query<{ total: number }>(
			'select count(*)::int as total from worker_heartbeats',
		);

		expect(rows.rows[0]?.total).toBe(1);
		expect(Date.now() - (lastBeatAt?.getTime() ?? 0)).toBeLessThan(60_000);
	});
});
