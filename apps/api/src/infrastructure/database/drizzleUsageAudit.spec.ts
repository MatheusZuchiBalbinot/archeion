import { eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillPath } from '@archeion/shared';

import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { createDatabase } from './database';
import { createUsageAudit } from './drizzleUsageAudit';
import { users } from './schema';

describe('the usage audit', () => {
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

	function audit(): ReturnType<typeof createUsageAudit> {
		return createUsageAudit(createDatabase(testApp.database.pool));
	}

	async function readCounters(): Promise<{ readonly itemCount: number; readonly usedBytes: number }> {
		const database = createDatabase(testApp.database.pool);
		const [owner] = await database
			.select({ itemCount: users.itemCount, usedBytes: users.usedBytes })
			.from(users)
			.where(eq(users.id, ana.id));

		if (owner === undefined) {
			throw new Error('Ana has no account row');
		}

		return owner;
	}

	// Folders, files, a pending upload, a new version and the trash: every path that moves a counter.
	async function busyDrive(): Promise<void> {
		const folder = await actions.createFolder(ana, ana.rootFolderId, 'Notas');
		const file = await actions.uploadFile(ana, folder.id, 'lista.txt', new TextEncoder().encode('pão'));

		await actions.uploadFile(ana, folder.id, 'lista.txt', new TextEncoder().encode('pão e leite'), 'replace');
		await actions.send(ana, 'POST', API_PATHS.uploads, {
			parentId: ana.rootFolderId,
			name: 'a caminho.txt',
			sizeBytes: 7,
		});
		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: file.id }));
	}

	it('finds nothing while the counters follow the rows', async () => {
		await busyDrive();

		expect(await audit().findDrift()).toEqual([]);
	});

	it('names the owner and both numbers of each counter once one drifts', async () => {
		await busyDrive();

		const before = await readCounters();

		await createDatabase(testApp.database.pool)
			.update(users)
			.set({ usedBytes: sql`${users.usedBytes} + 5` })
			.where(eq(users.id, ana.id));

		expect(await audit().findDrift()).toEqual([
			{
				ownerId: ana.id,
				items: { counted: before.itemCount, actual: before.itemCount },
				usedBytes: { counted: before.usedBytes + 5, actual: before.usedBytes },
				reservedBytes: { counted: 7, actual: 7 },
			},
		]);
	});
});
