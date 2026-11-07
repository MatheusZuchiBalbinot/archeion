import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillPath, userIdSchema } from '@archeion/shared';

import { buildRepositories } from '../../composition/repositories';
import { createDatabase } from '../../infrastructure/database/database';
import { createObjectDeletionQueue } from '../../infrastructure/database/drizzleObjectDeletionQueue';
import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, QUIET_FAILURE_LOG, type TestApp } from '../../test/buildTestApp';
import { SAMPLE_FILES } from '../../test/sampleFiles';
import type { FileStorage } from '../files/fileStorage';
import { buildEmptyTrash } from './emptyTrash';
import { buildPurgeObjectDeletions, type PurgeObjectDeletions } from './purgeObjectDeletions';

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
		const repositories = buildRepositories(createDatabase(testApp.database.pool));
		const failingStorage: FileStorage = { ...testApp.storage.storage, deletePublished: () => Promise.reject(new Error('storage is down')) };
		const emptyTrashDependencies = {
			transact: repositories.transact,
			deletionQueue: repositories.deletionQueue,
			storage: failingStorage,
			failureLog: QUIET_FAILURE_LOG,
		};

		await actions.send(person, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: file.id }));
		await buildEmptyTrash(emptyTrashDependencies)({ ownerId: userIdSchema.parse(person.id), requestId: 'request-1' });

		return actions.storageKeyOf(file.id);
	}

	async function countQueued(): Promise<number> {
		const result = await testApp.database.pool.query('select count(*)::int as total from object_deletions');

		return Number(result.rows[0]?.total);
	}

	it("deletes everyone's queued objects and empties the queue", async () => {
		expect(await countQueued()).toBe(2);

		expect(await buildWith(testApp.storage.storage)()).toBe(2);
		expect(await countQueued()).toBe(0);

		for (const storageKey of storageKeys) {
			expect(await testApp.storage.readPublished(storageKey)).toBeNull();
		}
	});

	it('stops when the storage keeps every object, leaving them queued', async () => {
		const keepingStorage: FileStorage = { ...testApp.storage.storage, deletePublished: () => Promise.resolve([]) };

		expect(await buildWith(keepingStorage)()).toBe(0);
		expect(await countQueued()).toBe(2);
	});

	it('rejects when the storage fails, leaving the queue as it was', async () => {
		const failingStorage: FileStorage = { ...testApp.storage.storage, deletePublished: () => Promise.reject(new Error('storage is down')) };

		await expect(buildWith(failingStorage)()).rejects.toThrow('storage is down');
		expect(await countQueued()).toBe(2);
	});
});
