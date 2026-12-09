import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type NodeId, type UserId } from '@archeion/shared';

import type { DomainEventOf } from '../../application/shared/domainEvents';
import { buildRepositories, type Repositories } from '../../composition/repositories';
import { NOTIFY_CHANNEL } from '../../constants/archeion';
import { createApiActions } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { createDatabase } from './database';
import { toNodeId, toUserId } from './rowMapping';

const ROLLED_BACK = 'rolled back on purpose';
// Enough folders to pass what a notification carries.
const MANY_FOLDERS = 300;

type Listener = {
	readonly messages: ReadonlyArray<unknown>;
	// A round trip on the listening connection: whatever was sent by then has arrived.
	readonly flush: () => Promise<void>;
};

describe('the event publisher', () => {
	let testApp: TestApp;
	let ownerId: UserId;
	let rootFolderId: NodeId;
	let repositories: Repositories;
	let client: pg.Client;

	beforeEach(async () => {
		testApp = await buildTestApp();

		const ana = await createApiActions(testApp).signInPerson('ana@example.com');

		ownerId = toUserId(ana.id);
		rootFolderId = toNodeId(ana.rootFolderId);
		repositories = buildRepositories(createDatabase(testApp.database.pool));
		client = new pg.Client({ connectionString: testApp.database.url });
		await client.connect();
	});

	afterEach(async () => {
		await client.end();
		await testApp.close();
	});

	async function listen(): Promise<Listener> {
		const messages: unknown[] = [];

		client.on('notification', (notification) => messages.push(JSON.parse(notification.payload ?? 'null')));
		await client.query(`listen ${NOTIFY_CHANNEL.changes}`);

		return {
			messages,
			flush: async () => {
				await client.query('select 1');
			},
		};
	}

	// An item that exists, for the history line the event writes.
	function rootRenamed(): DomainEventOf<'item_renamed'> {
		return { type: 'item_renamed', ownerId, nodeId: rootFolderId, parentId: rootFolderId, name: 'Meus arquivos' };
	}

	async function countRows(table: 'domain_events' | 'node_events'): Promise<number> {
		const result = await testApp.database.pool.query<{ total: number }>(`select count(*)::int as total from ${table}`);

		return result.rows[0]?.total ?? 0;
	}

	it('tells the owner’s pages of the change at the commit, and not before', async () => {
		const listener = await listen();
		let heardBeforeCommit = -1;

		await repositories.transact(ownerId, async ({ events }) => {
			await events.publish(rootRenamed());
			await listener.flush();
			heardBeforeCommit = listener.messages.length;
		});
		await listener.flush();

		expect(heardBeforeCommit).toBe(0);
		expect(listener.messages).toEqual([
			{ ownerId, change: { type: 'item_renamed', folderIds: [rootFolderId], jobId: null } },
		]);
	});

	it('keeps nothing and tells nobody when the change rolls back', async () => {
		const listener = await listen();
		const historyBefore = await countRows('node_events');
		const failing = repositories.transact(ownerId, async ({ events }) => {
			await events.publish(rootRenamed());

			throw new Error(ROLLED_BACK);
		});

		await expect(failing).rejects.toThrow(ROLLED_BACK);
		await listener.flush();

		expect(listener.messages).toEqual([]);
		expect(await countRows('domain_events')).toBe(0);
		expect(await countRows('node_events')).toBe(historyBefore);
	});

	it('sends a change too large to carry its folders without them, for the pages to fetch everything', async () => {
		const listener = await listen();
		const fromFolderIds = Array.from({ length: MANY_FOLDERS }, () => toNodeId(randomUUID()));

		await repositories.transact(ownerId, ({ events }) => events.publish({ type: 'items_deleted', ownerId, count: 1 }));
		await repositories.transact(ownerId, ({ events }) =>
			events.publish({ type: 'items_trashed', ownerId, nodeIds: [], fromFolderIds }),
		);
		await listener.flush();

		expect(listener.messages).toEqual([
			{ ownerId, change: { type: 'items_deleted', folderIds: [], jobId: null } },
			{ ownerId, change: { type: 'items_trashed', folderIds: [], jobId: null } },
		]);
	});
});
