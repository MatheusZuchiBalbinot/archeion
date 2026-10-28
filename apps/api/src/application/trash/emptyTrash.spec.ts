import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillApiPath, userIdSchema } from '@archeion/shared';

import { createDatabase } from '../../infrastructure/database/database';
import { createAuditLog } from '../../infrastructure/database/drizzleAuditLog';
import { createObjectDeletionQueue } from '../../infrastructure/database/drizzleObjectDeletionQueue';
import { createTrashRepository } from '../../infrastructure/database/drizzleTrashRepository';
import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { SAMPLE_FILES } from '../../test/sampleFiles';
import type { FileStorage } from '../files/fileStorage';
import { buildEmptyTrash, type EmptyTrash } from './emptyTrash';

describe('emptyTrash when the storage fails', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let ana: Person;

	beforeEach(async () => {
		testApp = await buildTestApp();
		actions = createApiActions(testApp);
		ana = await actions.signInPerson('ana@example.com');
	});

	afterEach(async () => {
		await testApp.close();
	});

	function buildWith(storage: FileStorage): EmptyTrash {
		const database = createDatabase(testApp.database.pool);

		const emptyTrashDependencies = {
			trash: createTrashRepository(database),
			deletionQueue: createObjectDeletionQueue(database),
			storage,
			auditLog: createAuditLog(database),
		};

		return buildEmptyTrash(emptyTrashDependencies);
	}

	async function countQueued(): Promise<number> {
		const result = await testApp.database.pool.query('select count(*)::int as total from object_deletions');

		return Number(result.rows[0]?.total);
	}

	it('empties the trash anyway, keeps the objects queued, and deletes them on the next empty', async () => {
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'relatório.pdf', SAMPLE_FILES.pdf);
		const storageKey = await actions.storageKeyOf(file.id);
		const failingStorage: FileStorage = { ...testApp.storage.storage, deletePublished: () => Promise.reject(new Error('storage is down')) };

		await actions.send(ana, 'POST', fillApiPath(API_PATHS.nodeTrash, { nodeId: file.id }));

		const firstEmpty = await buildWith(failingStorage)({ ownerId: userIdSchema.parse(ana.id), requestId: 'request-1' });

		expect(firstEmpty).toEqual({ removedItems: 1 });
		expect(await countQueued()).toBe(1);
		expect(await testApp.storage.readPublished(storageKey)).not.toBeNull();

		await buildWith(testApp.storage.storage)({ ownerId: userIdSchema.parse(ana.id), requestId: 'request-2' });

		expect(await countQueued()).toBe(0);
		expect(await testApp.storage.readPublished(storageKey)).toBeNull();
	});
});
