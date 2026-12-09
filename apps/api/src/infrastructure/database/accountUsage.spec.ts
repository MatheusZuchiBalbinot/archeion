import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildTestApp, type TestApp } from '../../test/buildTestApp';

describe('the space by content type', () => {
	let testApp: TestApp;

	beforeEach(async () => {
		testApp = await buildTestApp();
	});

	afterEach(async () => {
		await testApp.close();
	});

	// Read on every page: from the table, it fetches every ready file of the owner (ten thousand at
	// the item limit) only to add up two columns.
	it('is summed from an index that holds the type and the size of each ready file', async () => {
		const result = await testApp.database.pool.query<{ indexdef: string }>(
			`select indexdef from pg_indexes where tablename = 'nodes' and indexdef like '%(owner_id, content_type, size_bytes)%'`,
		);

		expect(result.rows).toEqual([
			{
				indexdef: expect.stringContaining(
					`WHERE ((kind = 'file'::node_kind) AND (status = 'ready'::file_status) AND (deleted_at IS NULL))`,
				),
			},
		]);
	});
});
