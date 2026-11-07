import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createTestDatabase, type TestDatabase } from '../../test/testDatabase';
import { createRunAlone } from './advisoryLock';

const LOCK_KEY = 4242;

describe('createRunAlone', () => {
	let testDatabase: TestDatabase;

	beforeEach(async () => {
		testDatabase = await createTestDatabase();
	});

	afterEach(async () => {
		await testDatabase.drop();
	});

	// Two workers starting together: one cleans up, the other leaves it.
	it('runs the work in one holder at a time, and lets the next one in once it ends', async () => {
		const first = createRunAlone(testDatabase.pool, LOCK_KEY);
		const second = createRunAlone(testDatabase.pool, LOCK_KEY);
		const { promise: firstHolding, resolve: letFirstFinish } = Promise.withResolvers<void>();
		const { promise: firstStarted, resolve: markFirstStarted } = Promise.withResolvers<void>();
		const firstRun = first(async () => {
			markFirstStarted();
			await firstHolding;
		});

		await firstStarted;

		expect(await second(() => Promise.resolve())).toBe(false);

		letFirstFinish();

		expect(await firstRun).toBe(true);
		expect(await second(() => Promise.resolve())).toBe(true);
	});
});
