import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillPath, userIdSchema } from '@archeion/shared';

import { buildRepositories } from '../../composition/repositories';
import { QUEUE_RETRY } from '../../constants/archeion';
import { createDatabase } from '../../infrastructure/database/database';
import { createObjectDeletionQueue } from '../../infrastructure/database/drizzleObjectDeletionQueue';
import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, QUIET_FAILURE_LOG, type TestApp } from '../../test/buildTestApp';
import { SAMPLE_FILES } from '../../test/sampleFiles';
import type { FileStorage } from '../files/fileStorage';
import { buildEmptyTrash } from './emptyTrash';
import { buildPurgeObjectDeletions, type PurgeObjectDeletions } from './purgeObjectDeletions';

const KEPT_ERROR = 'The storage kept the object';
// The seconds between the test's clock and the database's, taken as the same moment.
const CLOCK_SLACK_SECONDS = 5;

type QueuedRow = {
	readonly storageKey: string;
	readonly attempts: number;
	readonly isDue: boolean;
	readonly lastError: string | null;
};

describe('purgeObjectDeletions', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let storageKeys: ReadonlyArray<string>;

	beforeEach(async () => {
		testApp = await buildTestApp();
		actions = createApiActions(testApp);

		const ana = await actions.signInPerson('ana@example.com');
		const bruno = await actions.signInPerson('bruno@example.com');

		storageKeys = [await leaveQueuedObject(ana), await leaveQueuedObject(bruno)];
		// As queued by an empty, before any try: the failed empty above counted one.
		await testApp.database.pool.query(
			'update object_deletions set available_at = now(), attempts = 0, last_error = null',
		);
	});

	afterEach(async () => {
		await testApp.close();
	});

	function buildWith(storage: FileStorage): PurgeObjectDeletions {
		const deletionQueue = createObjectDeletionQueue(createDatabase(testApp.database.pool));

		return buildPurgeObjectDeletions({ deletionQueue, storage, failureLog: QUIET_FAILURE_LOG });
	}

	// Uploads a file, trashes it and empties the trash while the storage is down, so its object stays queued.
	async function leaveQueuedObject(person: Person): Promise<string> {
		const file = await actions.uploadFile(person, person.rootFolderId, 'relatório.pdf', SAMPLE_FILES.pdf);
		const storageKey = await actions.storageKeyOf(file.id);
		const repositories = buildRepositories(createDatabase(testApp.database.pool));
		const failingStorage: FileStorage = {
			...testApp.storage.storage,
			deletePublished: () => Promise.reject(new Error('storage is down')),
		};
		const emptyTrashDependencies = {
			transact: repositories.transact,
			deletionQueue: repositories.deletionQueue,
			storage: failingStorage,
			failureLog: QUIET_FAILURE_LOG,
		};

		await actions.send(person, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: file.id }));
		await buildEmptyTrash(emptyTrashDependencies)({ ownerId: userIdSchema.parse(person.id), requestId: 'request-1' });

		return storageKey;
	}

	async function countQueued(): Promise<number> {
		const result = await testApp.database.pool.query('select count(*)::int as total from object_deletions');

		return Number(result.rows[0]?.total);
	}

	async function readQueued(): Promise<ReadonlyArray<QueuedRow>> {
		const result = await testApp.database.pool.query<QueuedRow>(
			`select storage_key as "storageKey", attempts, available_at <= now() as "isDue", last_error as "lastError" from object_deletions order by storage_key`,
		);

		return result.rows;
	}

	// The longest wait of the queue, in seconds from now.
	async function readWaitSeconds(): Promise<number> {
		const result = await testApp.database.pool.query<{ wait: number }>(
			`select extract(epoch from max(available_at) - now())::float8 as wait from object_deletions`,
		);

		return result.rows[0]?.wait ?? 0;
	}

	async function makeDue(): Promise<void> {
		await testApp.database.pool.query('update object_deletions set available_at = now()');
	}

	it("deletes everyone's queued objects and empties the queue", async () => {
		expect(await countQueued()).toBe(2);

		expect(await buildWith(testApp.storage.storage)()).toBe(2);
		expect(await countQueued()).toBe(0);

		for (const storageKey of storageKeys) {
			expect(await testApp.storage.readPublished(storageKey)).toBeNull();
		}
	});

	it('puts back to wait the objects the storage keeps, and deletes the others', async () => {
		const [kept] = storageKeys;
		const keepingStorage: FileStorage = {
			...testApp.storage.storage,
			deletePublished: (keys) => testApp.storage.storage.deletePublished(keys.filter((key) => key !== kept)),
		};

		expect(await buildWith(keepingStorage)()).toBe(1);
		expect(await readQueued()).toEqual([{ storageKey: kept, attempts: 1, isDue: false, lastError: KEPT_ERROR }]);
		expect(await readWaitSeconds()).toBeCloseTo(QUEUE_RETRY.baseDelaySeconds, -1);
		expect(await buildWith(testApp.storage.storage)()).toBe(0);
	});

	it('tries a kept object again once its wait is over, waiting twice as long after each failure', async () => {
		const keepingStorage: FileStorage = { ...testApp.storage.storage, deletePublished: () => Promise.resolve([]) };

		await buildWith(keepingStorage)();
		await makeDue();
		await buildWith(keepingStorage)();

		expect((await readQueued()).map((row) => row.attempts)).toEqual([2, 2]);
		expect(await readWaitSeconds()).toBeGreaterThan(QUEUE_RETRY.baseDelaySeconds * 2 - CLOCK_SLACK_SECONDS);

		await makeDue();

		expect(await buildWith(testApp.storage.storage)()).toBe(2);
		expect(await readQueued()).toEqual([]);
	});

	it('rejects when the storage fails, keeping the objects queued for later', async () => {
		const failingStorage: FileStorage = {
			...testApp.storage.storage,
			deletePublished: () => Promise.reject(new Error('storage is down')),
		};

		await expect(buildWith(failingStorage)()).rejects.toThrow('storage is down');
		expect((await readQueued()).map((row) => row.lastError)).toEqual([
			'Error: storage is down',
			'Error: storage is down',
		]);
	});
});
