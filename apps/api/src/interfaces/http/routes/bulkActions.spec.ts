import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	locatedNodePageSchema,
	movedNodesResponseSchema,
	starredNodesResponseSchema,
	trashedNodesResponseSchema,
	trashPageSchema,
} from '@archeion/shared';

import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';

describe('several items at once', () => {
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

	it('moves several items into a folder in one request', async () => {
		const target = await actions.createFolder(ana, ana.rootFolderId, 'Arquivo');
		const first = await actions.createFolder(ana, ana.rootFolderId, 'Contas');
		const second = await actions.createFolder(ana, ana.rootFolderId, 'Fotos');
		const response = await actions.send(ana, 'POST', API_PATHS.nodesMove, {
			nodeIds: [first.id, second.id],
			parentId: target.id,
		});

		expect(response.statusCode).toBe(200);
		expect(movedNodesResponseSchema.parse(response.json()).items.map((item) => item.parentId)).toEqual([
			target.id,
			target.id,
		]);
		expect(await actions.listNames(ana, target.id)).toEqual(['folder:Contas', 'folder:Fotos']);
	});

	it('moves none when one of them cannot go, a name taken there', async () => {
		const target = await actions.createFolder(ana, ana.rootFolderId, 'Arquivo');
		const free = await actions.createFolder(ana, ana.rootFolderId, 'Contas');
		const taken = await actions.createFolder(ana, ana.rootFolderId, 'Fotos');

		await actions.createFolder(ana, target.id, 'Fotos');

		const response = await actions.send(ana, 'POST', API_PATHS.nodesMove, {
			nodeIds: [free.id, taken.id],
			parentId: target.id,
		});

		expect(errorCodeOf(response)).toBe('name_conflict');
		expect(await actions.listNames(ana, target.id)).toEqual(['folder:Fotos']);
	});

	it('sends several items to the trash in one request, each in a batch of its own', async () => {
		const first = await actions.createFolder(ana, ana.rootFolderId, 'Contas');
		const second = await actions.createFolder(ana, ana.rootFolderId, 'Fotos');
		const response = await actions.send(ana, 'POST', API_PATHS.nodesTrash, { nodeIds: [first.id, second.id] });
		const { batchIds } = trashedNodesResponseSchema.parse(response.json());
		const trash = trashPageSchema.parse((await actions.send(ana, 'GET', API_PATHS.trash)).json());

		expect(new Set(batchIds).size).toBe(2);
		expect(trash.items.map((item) => item.batchId).toSorted()).toEqual([...batchIds].toSorted());
	});

	it('sends none to the trash when one of them is not the person’s', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const own = await actions.createFolder(ana, ana.rootFolderId, 'Contas');
		const other = await actions.createFolder(bruno, bruno.rootFolderId, 'Dele');
		const response = await actions.send(ana, 'POST', API_PATHS.nodesTrash, { nodeIds: [own.id, other.id] });

		expect(response.statusCode).toBe(404);
		expect(await actions.listNames(ana, ana.rootFolderId)).toEqual(['folder:Contas']);
	});

	async function starredNames(person: Person): Promise<ReadonlyArray<string>> {
		const page = locatedNodePageSchema.parse((await actions.send(person, 'GET', API_PATHS.starred)).json());

		return page.items.map((item) => item.node.name).toSorted();
	}

	it('stars several items in one request, and takes the stars away the same way', async () => {
		const first = await actions.createFolder(ana, ana.rootFolderId, 'Contas');
		const second = await actions.createFolder(ana, ana.rootFolderId, 'Fotos');
		const response = await actions.send(ana, 'POST', API_PATHS.nodesStar, {
			nodeIds: [first.id, second.id, first.id],
			isStarred: true,
		});

		expect(response.statusCode).toBe(200);
		expect(starredNodesResponseSchema.parse(response.json()).items.map((item) => item.isStarred)).toEqual([true, true]);
		expect(await starredNames(ana)).toEqual(['Contas', 'Fotos']);

		await actions.send(ana, 'POST', API_PATHS.nodesStar, { nodeIds: [first.id, second.id], isStarred: false });

		expect(await starredNames(ana)).toEqual([]);
	});

	it('stars none when one of them is not the person’s, is the root or is in the trash', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const own = await actions.createFolder(ana, ana.rootFolderId, 'Contas');
		const trashed = await actions.createFolder(ana, ana.rootFolderId, 'Velha');
		const other = await actions.createFolder(bruno, bruno.rootFolderId, 'Dele');

		await actions.send(ana, 'POST', API_PATHS.nodesTrash, { nodeIds: [trashed.id] });

		for (const outsider of [other.id, ana.rootFolderId, trashed.id]) {
			const response = await actions.send(ana, 'POST', API_PATHS.nodesStar, {
				nodeIds: [own.id, outsider],
				isStarred: true,
			});

			expect(response.statusCode).toBe(404);
		}

		expect(await starredNames(ana)).toEqual([]);
	});
});
