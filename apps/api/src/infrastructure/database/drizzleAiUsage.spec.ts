import pg from 'pg';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { userIdSchema } from '@archeion/shared';

import { createApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { createUsageReader } from './accountUsage';
import { createDatabase } from './database';
import { createAiUsage } from './drizzleAiUsage';

const LIMITS = { maxRequests: 10, maxTokens: 1000 };
const ALLOWANCE = { owner: LIMITS, everyone: LIMITS };
// The two ends of the clock: at any moment of a UTC day, the date in at least one of them differs.
const FAR_TIME_ZONES = ['Etc/GMT-14', 'Etc/GMT+12'];

describe('the day an AI request counts on', () => {
	let testApp: TestApp;
	let ana: Person;

	beforeEach(async () => {
		testApp = await buildTestApp();
		ana = await createApiActions(testApp).signInPerson('ana@example.com');
	});

	afterEach(async () => {
		await testApp.close();
	});

	it.each(FAR_TIME_ZONES)('is the UTC day even for a session in %s', async (timeZone) => {
		const pool = new pg.Pool({ connectionString: testApp.database.url, options: `-c TimeZone=${timeZone}`, max: 1 });

		try {
			await createAiUsage(createDatabase(pool)).take(userIdSchema.parse(ana.id), ALLOWANCE);

			const stored = await pool.query<{ isUtcDay: boolean }>(`select day = (now() at time zone 'utc')::date as "isUtcDay" from ai_usage`);

			expect(stored.rows).toEqual([{ isUtcDay: true }]);
		} finally {
			await pool.end();
		}
	});

	it.each(FAR_TIME_ZONES)('is the day the usage page reads, even for a session in %s', async (timeZone) => {
		const pool = new pg.Pool({ connectionString: testApp.database.url, options: `-c TimeZone=${timeZone}`, max: 1 });
		const ownerId = userIdSchema.parse(ana.id);

		try {
			const database = createDatabase(pool);

			await createAiUsage(database).take(ownerId, ALLOWANCE);

			await expect(createUsageReader(database).readAiRequestsToday(ownerId)).resolves.toBe(1);
		} finally {
			await pool.end();
		}
	});
});
