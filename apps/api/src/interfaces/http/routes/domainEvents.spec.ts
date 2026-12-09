import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillPath, trashedNodeResponseSchema } from '@archeion/shared';

import { createApiActions, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';

const ONE_DAY_SECONDS = 86_400;

type StoredEvent = { readonly type: string; readonly payload: Record<string, unknown> };

describe('domain events', () => {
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

	async function eventsOf(person: Person): Promise<ReadonlyArray<StoredEvent>> {
		const result = await testApp.database.pool.query<StoredEvent>(
			`select type, payload from domain_events where owner_id = $1 order by occurred_at, id`,
			[person.id],
		);

		return result.rows;
	}

	async function deliveriesOf(
		person: Person,
	): Promise<ReadonlyArray<{ readonly type: string; readonly consumer: string }>> {
		const result = await testApp.database.pool.query<{ type: string; consumer: string }>(
			`select e.type, d.consumer from event_deliveries d join domain_events e on e.id = d.event_id where e.owner_id = $1 order by e.occurred_at, e.id`,
			[person.id],
		);

		return result.rows;
	}

	async function trash(nodeId: string): Promise<string> {
		const response = await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId }));

		return trashedNodeResponseSchema.parse(response.json()).batchId;
	}

	it('tells each change to the drive once, in the order it happened', async () => {
		const folder = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'roteiro.pdf', SAMPLE_FILES.pdf);

		await actions.send(ana, 'PATCH', fillPath(API_PATHS.node, { nodeId: file.id }), { name: 'mapa.pdf' });
		await actions.send(ana, 'POST', API_PATHS.nodesMove, { nodeIds: [file.id], parentId: folder.id });

		const batchId = await trash(folder.id);

		await actions.send(ana, 'POST', API_PATHS.trashRestore, { items: [{ batchId }] });
		await trash(folder.id);
		await actions.send(ana, 'POST', API_PATHS.trashEmpty);

		const events = await eventsOf(ana);

		expect(events.map((event) => event.type)).toEqual([
			'folder_created',
			'file_uploaded',
			'item_renamed',
			'items_moved',
			'items_trashed',
			'items_restored',
			'items_trashed',
			'items_deleted',
		]);
		expect(events.at(-1)?.payload).toMatchObject({ count: 2 });
	});

	it('writes the item history in the same transaction as the event', async () => {
		const folder = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');
		const history = await testApp.database.pool.query<{ kind: string; name: string }>(
			`select kind, name from node_events where node_id = $1`,
			[folder.id],
		);

		expect(history.rows).toEqual([{ kind: 'created', name: 'Viagem' }]);
	});

	it('queues the product metrics of an upload and of a new link, and nothing for the rest', async () => {
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'roteiro.pdf', SAMPLE_FILES.pdf);

		await actions.createFolder(ana, ana.rootFolderId, 'Viagem');
		await actions.send(ana, 'POST', fillPath(API_PATHS.fileShareLinks, { fileId: file.id }), {
			expiresInSeconds: ONE_DAY_SECONDS,
		});

		expect(await deliveriesOf(ana)).toEqual([
			{ type: 'file_uploaded', consumer: 'product_metrics' },
			{ type: 'share_link_created', consumer: 'product_metrics' },
		]);
	});

	it('tells nothing of a change that failed', async () => {
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'roteiro.pdf', SAMPLE_FILES.pdf);

		await actions.uploadFile(ana, ana.rootFolderId, 'mapa.pdf', SAMPLE_FILES.pdf);

		const response = await actions.send(ana, 'PATCH', fillPath(API_PATHS.node, { nodeId: file.id }), {
			name: 'mapa.pdf',
		});

		expect(response.statusCode).toBe(409);
		expect((await eventsOf(ana)).map((event) => event.type)).toEqual(['file_uploaded', 'file_uploaded']);
	});
});
