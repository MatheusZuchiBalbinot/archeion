import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillPath, userIdSchema } from '@archeion/shared';

import { buildRepositories } from '../../composition/repositories';
import { createDatabase } from '../../infrastructure/database/database';
import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { SAMPLE_FILES } from '../../test/sampleFiles';
import type { FileStorage } from '../files/fileStorage';
import type { FailureLog } from '../shared/failureLog';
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

	// What the use case told the logs, so a failure it rides over is seen not to be silent.
	const warnings: string[] = [];
	const failureLog: FailureLog = { warn: (_fields, message) => warnings.push(message) };

	function buildWith(storage: FileStorage): EmptyTrash {
		const repositories = buildRepositories(createDatabase(testApp.database.pool));
		const emptyTrashDependencies = {
			transact: repositories.transact,
			deletionQueue: repositories.deletionQueue,
			storage,
			failureLog,
		};

		return buildEmptyTrash(emptyTrashDependencies);
	}

	async function countQueued(): Promise<number> {
		const result = await testApp.database.pool.query('select count(*)::int as total from object_deletions');

		return Number(result.rows[0]?.total);
	}

	it('empties the trash anyway, keeps the objects queued, and deletes them on an empty after their wait', async () => {
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'relatório.pdf', SAMPLE_FILES.pdf);
		const storageKey = await actions.storageKeyOf(file.id);
		const failingStorage: FileStorage = {
			...testApp.storage.storage,
			deletePublished: () => Promise.reject(new Error('storage is down')),
		};

		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: file.id }));

		const firstEmpty = await buildWith(failingStorage)({ ownerId: userIdSchema.parse(ana.id), requestId: 'request-1' });

		expect(firstEmpty).toEqual({ removedItems: 1 });
		expect(await countQueued()).toBe(1);
		expect(await testApp.storage.readPublished(storageKey)).not.toBeNull();
		expect(warnings).toEqual(['could not delete queued objects; they stay queued']);

		await testApp.database.pool.query('update object_deletions set available_at = now()');
		await buildWith(testApp.storage.storage)({ ownerId: userIdSchema.parse(ana.id), requestId: 'request-2' });

		expect(await countQueued()).toBe(0);
		expect(await testApp.storage.readPublished(storageKey)).toBeNull();
	});
});
