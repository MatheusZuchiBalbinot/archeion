import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillPath, MS_PER_DAY, TRASH_RETENTION_DAYS, trashedNodeResponseSchema, trashPageSchema, type UserId } from '@archeion/shared';

import { createDatabase } from '../../infrastructure/database/database';
import { createTrashRepository } from '../../infrastructure/database/drizzleTrashRepository';
import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { SAMPLE_FILES } from '../../test/sampleFiles';
import { buildPurgeExpiredTrash, type PurgeExpiredTrash } from './purgeExpiredTrash';
import type { TrashRepository, TrashTransaction } from './trashRepository';

describe('purgeExpiredTrash', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let ana: Person;
	let purgeExpiredTrash: PurgeExpiredTrash;

	beforeEach(async () => {
		testApp = await buildTestApp();
		actions = createApiActions(testApp);
		ana = await actions.signInPerson('ana@example.com');

		purgeExpiredTrash = buildPurgeExpiredTrash({ trash: createTrashRepository(createDatabase(testApp.database.pool)) });
	});

	afterEach(async () => {
		await testApp.close();
	});

	async function trash(nodeId: string, daysAgo: number, person: Person = ana): Promise<string> {
		const response = await actions.send(person, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId }));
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

		expect(result).toEqual({ owners: 1, removedItems: 2, failures: [] });
		expect(left.items.map((item) => item.batchId)).toEqual([keptBatch]);
		expect(await actions.readUsage(ana)).toMatchObject({ itemCount: 1, usedBytes: 0 });
	});

	it('does nothing when nothing is old enough', async () => {
		const folder = await actions.createFolder(ana, ana.rootFolderId, 'Ontem');

		await trash(folder.id, 1);

		expect(await purgeExpiredTrash(new Date(Date.now() + MS_PER_DAY))).toEqual({ owners: 0, removedItems: 0, failures: [] });
	});

	it('goes on with the other owners when one of them fails, and reports that one', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const anaFolder = await actions.createFolder(ana, ana.rootFolderId, 'Da Ana');
		const brunoFolder = await actions.createFolder(bruno, bruno.rootFolderId, 'Do Bruno');

		await trash(anaFolder.id, TRASH_RETENTION_DAYS + 1);
		await trash(brunoFolder.id, TRASH_RETENTION_DAYS + 1, bruno);

		const realTrash = createTrashRepository(createDatabase(testApp.database.pool));
		const failure = new Error('this owner fails');

		function runExclusive<T>(ownerId: UserId, work: (transaction: TrashTransaction) => Promise<T>): Promise<T> {
			return ownerId === ana.id ? Promise.reject(failure) : realTrash.runExclusive(ownerId, work);
		}

		const failingForAna: TrashRepository = { ...realTrash, runExclusive };
		const result = await buildPurgeExpiredTrash({ trash: failingForAna })(new Date());

		expect(result).toEqual({ owners: 2, removedItems: 1, failures: [{ ownerId: ana.id, error: failure }] });
		expect(await actions.readUsage(bruno)).toMatchObject({ itemCount: 0 });
	});
});
