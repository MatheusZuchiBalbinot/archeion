import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillPath, nodeCopySchema } from '@archeion/shared';

import type { FolderTreeQuery } from '../../application/copies/copyPorts';
import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { SAMPLE_FILES } from '../../test/sampleFiles';
import { createDatabase } from './database';
import { createCopyNodes } from './drizzleCopyNodes';
import { toNodeId, toUserId } from './rowMapping';

// More than one insert's worth of rows, so the copy writes its nodes in more than one command.
const MANY_SUBFOLDERS = 600;

describe('the nodes of a folder copy', () => {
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

	async function copyFolder(folderId: string): Promise<string> {
		const response = await actions.send(ana, 'POST', fillPath(API_PATHS.nodeCopy, { nodeId: folderId }));
		const copied = nodeCopySchema.parse(response.json());

		if (copied.kind !== 'folder') {
			throw new Error('Expected a folder copy');
		}

		return copied.folder.id;
	}

	// Each node under the folder, as its path from it, with its kind and status.
	async function pathsUnder(folderId: string): Promise<ReadonlyArray<string>> {
		const result = await testApp.database.pool.query<{ path: string }>(
			`with recursive tree as (
				select id, kind, status, name::text as path from nodes where parent_id = $1
				union all
				select c.id, c.kind, c.status, tree.path || '/' || c.name from nodes c join tree on c.parent_id = tree.id
			)
			select kind || ':' || path || ':' || coalesce(status::text, '-') as path from tree order by path`,
			[folderId],
		);

		return result.rows.map((row) => row.path);
	}

	it('copies a folder many levels deep, each node under the copy of its parent and with its own name', async () => {
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');
		const photos = await actions.createFolder(ana, trip.id, 'Fotos');
		const beach = await actions.createFolder(ana, photos.id, 'Praia');
		const day = await actions.createFolder(ana, beach.id, 'Dia 1');

		await actions.uploadFile(ana, day.id, 'mar.png', SAMPLE_FILES.png);
		await actions.uploadFile(ana, trip.id, 'roteiro.pdf', SAMPLE_FILES.pdf);

		const copyId = await copyFolder(trip.id);

		expect(await pathsUnder(copyId)).toEqual([
			'file:Fotos/Praia/Dia 1/mar.png:pending',
			'file:roteiro.pdf:pending',
			'folder:Fotos:-',
			'folder:Fotos/Praia:-',
			'folder:Fotos/Praia/Dia 1:-',
		]);
	});

	it('writes every node of a copy larger than one insert takes', async () => {
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');

		await testApp.database.pool.query(
			`insert into nodes (owner_id, parent_id, kind, name) select $1, $2, 'folder', 'Pasta ' || n from generate_series(1, $3::int) n`,
			[ana.id, trip.id, MANY_SUBFOLDERS],
		);

		const copyId = await copyFolder(trip.id);

		expect(await pathsUnder(copyId)).toHaveLength(MANY_SUBFOLDERS);
	});

	it('reads one node past the limit at most, enough to refuse the copy', async () => {
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');

		for (const name of ['a.pdf', 'b.pdf', 'c.pdf', 'd.pdf']) {
			await actions.uploadFile(ana, trip.id, name, SAMPLE_FILES.pdf);
		}

		const copyNodes = createCopyNodes(createDatabase(testApp.database.pool));
		const query: FolderTreeQuery = {
			ownerId: toUserId(ana.id),
			folderId: toNodeId(trip.id),
			maxItems: 2,
		};
		const tree = await copyNodes.readFolderTree(query);

		expect(tree?.descendants).toHaveLength(3);
	});
});
