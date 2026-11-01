import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	collectionListSchema,
	collectionSchema,
	fillApiPath,
	locatedNodePageSchema,
	MAX_COLLECTIONS,
	type CollectionDto,
} from '@archeion/shared';

import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';

describe('collections', () => {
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

	async function createCollection(person: Person, name: string): Promise<CollectionDto> {
		const response = await actions.send(person, 'POST', API_PATHS.collections, { name });

		expect(response.statusCode).toBe(201);

		return collectionSchema.parse(response.json());
	}

	function itemPath(collectionId: string, nodeId: string): string {
		return fillApiPath(API_PATHS.collectionItem, { collectionId, nodeId });
	}

	async function itemNames(collectionId: string): Promise<ReadonlyArray<string>> {
		const response = await actions.send(ana, 'GET', fillApiPath(API_PATHS.collectionItems, { collectionId }));

		return locatedNodePageSchema.parse(response.json()).items.map((item) => `${item.node.name} @ ${item.location.name}`);
	}

	it('gathers files and folders from different places, leaving them where they are', async () => {
		const home = await actions.createFolder(ana, ana.rootFolderId, 'Casa');
		const work = await actions.createFolder(ana, ana.rootFolderId, 'Trabalho');
		const rent = await actions.uploadFile(ana, home.id, 'aluguel.pdf', SAMPLE_FILES.pdf);
		const salary = await actions.uploadFile(ana, work.id, 'salário.pdf', SAMPLE_FILES.pdf);
		const taxes = await createCollection(ana, 'Imposto 2026');

		expect((await actions.send(ana, 'PUT', itemPath(taxes.id, rent.id))).statusCode).toBe(200);
		await actions.send(ana, 'PUT', itemPath(taxes.id, salary.id));
		// Twice: still one entry.
		const again = collectionSchema.parse((await actions.send(ana, 'PUT', itemPath(taxes.id, salary.id))).json());

		expect(again.itemCount).toBe(2);
		expect(await itemNames(taxes.id)).toEqual(['aluguel.pdf @ Casa', 'salário.pdf @ Trabalho']);
		expect(await actions.listNames(ana, home.id)).toEqual(['file:aluguel.pdf']);

		await actions.send(ana, 'DELETE', itemPath(taxes.id, rent.id));

		expect(await itemNames(taxes.id)).toEqual(['salário.pdf @ Trabalho']);
	});

	it('hides an item while it is in the trash, renames and deletes a collection without touching its items', async () => {
		const rent = await actions.uploadFile(ana, ana.rootFolderId, 'aluguel.pdf', SAMPLE_FILES.pdf);
		const house = await createCollection(ana, 'Casa');

		await actions.send(ana, 'PUT', itemPath(house.id, rent.id));
		await actions.send(ana, 'POST', fillApiPath(API_PATHS.nodeTrash, { nodeId: rent.id }));

		const listed = collectionListSchema.parse((await actions.send(ana, 'GET', API_PATHS.collections)).json());

		expect(listed.items).toMatchObject([{ id: house.id, itemCount: 0 }]);
		expect(await itemNames(house.id)).toEqual([]);

		const renamed = await actions.send(ana, 'PATCH', fillApiPath(API_PATHS.collection, { collectionId: house.id }), { name: '  Apartamento ' });

		expect(collectionSchema.parse(renamed.json()).name).toBe('Apartamento');
		expect((await actions.send(ana, 'DELETE', fillApiPath(API_PATHS.collection, { collectionId: house.id }))).statusCode).toBe(204);
		expect(collectionListSchema.parse((await actions.send(ana, 'GET', API_PATHS.collections)).json()).items).toEqual([]);
	});

	it('keeps collections to their owner, and stops at the limit', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const rent = await actions.uploadFile(ana, ana.rootFolderId, 'aluguel.pdf', SAMPLE_FILES.pdf);
		const house = await createCollection(ana, 'Casa');
		const his = await createCollection(bruno, 'Dele');

		expect((await actions.send(bruno, 'GET', fillApiPath(API_PATHS.collectionItems, { collectionId: house.id }))).statusCode).toBe(404);
		expect((await actions.send(bruno, 'PUT', itemPath(house.id, rent.id))).statusCode).toBe(404);
		// His collection, her file: still no.
		expect((await actions.send(bruno, 'PUT', itemPath(his.id, rent.id))).statusCode).toBe(404);
		expect((await actions.send(ana, 'PUT', itemPath(house.id, ana.rootFolderId))).statusCode).toBe(404);

		for (let index = 1; index < MAX_COLLECTIONS; index += 1) {
			await createCollection(ana, `Coleção ${String(index)}`);
		}

		expect(errorCodeOf(await actions.send(ana, 'POST', API_PATHS.collections, { name: 'Uma a mais' }))).toBe('collection_limit_reached');
	});
});
