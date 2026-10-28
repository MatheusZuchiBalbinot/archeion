import { afterEach, describe, expect, it } from 'vitest';

import { createTestDatabase, type TestDatabase } from '../../test/testDatabase';
import { createPool, isDatabaseReachable } from './database';

// Nothing listens on port 1, so the connection is refused at once.
const UNREACHABLE_DATABASE_URL = 'postgres://nobody:nothing@127.0.0.1:1/none';

describe('isDatabaseReachable', () => {
	let testDatabase: TestDatabase | undefined;

	afterEach(async () => {
		await testDatabase?.drop();
		testDatabase = undefined;
	});

	it('is true for a database that answers', async () => {
		testDatabase = await createTestDatabase();

		expect(await isDatabaseReachable(testDatabase.pool)).toBe(true);
	});

	it('is false, without throwing, for a database that does not', async () => {
		const pool = createPool(UNREACHABLE_DATABASE_URL);

		expect(await isDatabaseReachable(pool)).toBe(false);
		await pool.end();
	});
});
