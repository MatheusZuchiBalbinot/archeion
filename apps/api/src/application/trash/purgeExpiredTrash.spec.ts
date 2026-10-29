import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillApiPath, TRASH_RETENTION_DAYS, trashedNodeResponseSchema, trashPageSchema } from '@archeion/shared';

import { createDatabase } from '../../infrastructure/database/database';
import { createObjectDeletionQueue } from '../../infrastructure/database/drizzleObjectDeletionQueue';
import { createTrashRepository } from '../../infrastructure/database/drizzleTrashRepository';
import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { SAMPLE_FILES } from '../../test/sampleFiles';
import { buildPurgeExpiredTrash, type PurgeExpiredTrash } from './purgeExpiredTrash';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

describe('purgeExpiredTrash', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let ana: Person;
	let purgeExpiredTrash: PurgeExpiredTrash;

	beforeEach(async () => {
		testApp = await buildTestApp();
		actions = createApiActions(testApp);
		ana = await actions.signInPerson('ana@example.com');

		const database = createDatabase(testApp.database.pool);

		purgeExpiredTrash = buildPurgeExpiredTrash({
			trash: createTrashRepository(database),
			deletionQueue: createObjectDeletionQueue(database),
			storage: testApp.storage.storage,
		});
	});

	afterEach(async () => {
		await testApp.close();
	});

	async function trash(nodeId: string, daysAgo: number): Promise<string> {
		const response = await actions.send(ana, 'POST', fillApiPath(API_PATHS.nodeTrash, { nodeId }));
		const { batchId } = trashedNodeResponseSchema.parse(response.json());

		await testApp.database.pool.query(`update trash_batches set trashed_at = now() - make_interval(days => $1) where id = $2`, [daysAgo, batchId]);

		return batchId;
	}

	it('deletes what has been in the trash past the retention, with its subtree, and gives the space back', async () => {
		const old = await actions.createFolder(ana, ana.rootFolderId, 'Antiga');

		await actions.uploadFile(ana, old.id, 'dentro.pdf', SAMPLE_FILES.pdf);

		const recent = await actions.createFolder(ana, ana.rootFolderId, 'Recente');

		await trash(old.id, TRASH_RETENTION_DAYS + 1);

		const keptBatch = await trash(recent.id, TRASH_RETENTION_DAYS - 1);
		const result = await purgeExpiredTrash(new Date());
		const left = trashPageSchema.parse((await actions.send(ana, 'GET', API_PATHS.trash)).json());

		expect(result).toEqual({ owners: 1, removedItems: 2 });
		expect(left.items.map((item) => item.batchId)).toEqual([keptBatch]);
		expect(await actions.readUsage(ana)).toMatchObject({ itemCount: 1, usedBytes: 0 });
	});

	it('does nothing when nothing is old enough', async () => {
		const folder = await actions.createFolder(ana, ana.rootFolderId, 'Ontem');

		await trash(folder.id, 1);

		expect(await purgeExpiredTrash(new Date(Date.now() + MS_PER_DAY))).toEqual({ owners: 0, removedItems: 0 });
	});
});
