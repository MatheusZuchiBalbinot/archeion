import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	collectionListSchema,
	collectionSchema,
	fillPath,
	locatedNodePageSchema,
	MAX_COLLECTION_ITEMS,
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
		return fillPath(API_PATHS.collectionItem, { collectionId, nodeId });
	}

	async function itemNames(collectionId: string): Promise<ReadonlyArray<string>> {
		const response = await actions.send(ana, 'GET', fillPath(API_PATHS.collectionItems, { collectionId }));

		return locatedNodePageSchema
			.parse(response.json())
			.items.map((item) => `${item.node.name} @ ${item.location.name}`);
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

	it('makes a collection of a folder’s own files, by name, with its first image as the cover', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');
		const inside = await actions.createFolder(ana, trip.id, 'Rascunhos');
		const beach = await actions.uploadFile(ana, trip.id, 'praia.png', SAMPLE_FILES.png);
		const old = await actions.uploadFile(ana, trip.id, 'antigo.pdf', SAMPLE_FILES.pdf);
		const path = fillPath(API_PATHS.folderCollection, { folderId: trip.id });

		await actions.uploadFile(ana, trip.id, 'bilhetes.pdf', SAMPLE_FILES.pdf);
		await actions.uploadFile(ana, inside.id, 'ideia.txt', SAMPLE_FILES.text);
		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: old.id }));

		const response = await actions.send(ana, 'POST', path);
		const album = collectionSchema.parse(response.json());

		expect(response.statusCode).toBe(201);
		expect(album).toMatchObject({ name: 'Viagem', itemCount: 2, coverId: beach.id });
		expect(await itemNames(album.id)).toEqual(['bilhetes.pdf @ Viagem', 'praia.png @ Viagem']);
		expect((await actions.send(bruno, 'POST', path)).statusCode).toBe(404);
		expect(
			(await actions.send(ana, 'POST', fillPath(API_PATHS.folderCollection, { folderId: ana.rootFolderId })))
				.statusCode,
		).toBe(404);
	});

	it('keeps the person’s order, new items last, and moves one up or down past the hidden ones', async () => {
		const first = await actions.uploadFile(ana, ana.rootFolderId, 'b.pdf', SAMPLE_FILES.pdf);
		const second = await actions.uploadFile(ana, ana.rootFolderId, 'a.pdf', SAMPLE_FILES.pdf);
		const third = await actions.uploadFile(ana, ana.rootFolderId, 'c.pdf', SAMPLE_FILES.pdf);
		const trip = await createCollection(ana, 'Viagem');
		const movePath = (nodeId: string): string =>
			fillPath(API_PATHS.collectionItemMove, { collectionId: trip.id, nodeId });

		for (const item of [first, second, third]) {
			await actions.send(ana, 'PUT', itemPath(trip.id, item.id));
		}

		expect(await itemNames(trip.id)).toEqual(['b.pdf @ ', 'a.pdf @ ', 'c.pdf @ ']);

		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: second.id }));
		await actions.send(ana, 'POST', movePath(third.id), { direction: 'up' });

		// Past the item in the trash, to the first place.
		expect(await itemNames(trip.id)).toEqual(['c.pdf @ ', 'b.pdf @ ']);
		expect((await actions.send(ana, 'POST', movePath(third.id), { direction: 'up' })).statusCode).toBe(200);
		expect(await itemNames(trip.id)).toEqual(['c.pdf @ ', 'b.pdf @ ']);
		expect((await actions.send(ana, 'POST', movePath(third.id), { direction: 'sideways' })).statusCode).toBe(400);
	});

	it('takes a description, and an image of its own as the cover, nothing else', async () => {
		const photo = await actions.uploadFile(ana, ana.rootFolderId, 'praia.png', SAMPLE_FILES.png);
		const notes = await actions.uploadFile(ana, ana.rootFolderId, 'notas.pdf', SAMPLE_FILES.pdf);
		const outside = await actions.uploadFile(ana, ana.rootFolderId, 'fora.png', SAMPLE_FILES.png);
		const trip = await createCollection(ana, 'Viagem');
		const coverPath = fillPath(API_PATHS.collectionCover, { collectionId: trip.id });

		await actions.send(ana, 'PUT', itemPath(trip.id, photo.id));
		await actions.send(ana, 'PUT', itemPath(trip.id, notes.id));

		const edited = await actions.send(ana, 'PATCH', fillPath(API_PATHS.collection, { collectionId: trip.id }), {
			name: 'Viagem 2026',
			description: '  Lisboa e Porto  ',
		});

		expect(collectionSchema.parse(edited.json())).toMatchObject({ name: 'Viagem 2026', description: 'Lisboa e Porto' });
		expect(
			collectionSchema.parse((await actions.send(ana, 'PUT', coverPath, { nodeId: photo.id })).json()).coverId,
		).toBe(photo.id);
		expect((await actions.send(ana, 'PUT', coverPath, { nodeId: notes.id })).statusCode).toBe(404);
		expect((await actions.send(ana, 'PUT', coverPath, { nodeId: outside.id })).statusCode).toBe(404);
		expect(
			collectionSchema.parse((await actions.send(ana, 'PUT', coverPath, { nodeId: null })).json()).coverId,
		).toBeNull();
	});

	it('hides an item while it is in the trash, renames and deletes a collection without touching its items', async () => {
		const rent = await actions.uploadFile(ana, ana.rootFolderId, 'aluguel.pdf', SAMPLE_FILES.pdf);
		const house = await createCollection(ana, 'Casa');

		await actions.send(ana, 'PUT', itemPath(house.id, rent.id));
		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: rent.id }));

		const listed = collectionListSchema.parse((await actions.send(ana, 'GET', API_PATHS.collections)).json());

		expect(listed.items).toMatchObject([{ id: house.id, itemCount: 0 }]);
		expect(await itemNames(house.id)).toEqual([]);

		const renamed = await actions.send(ana, 'PATCH', fillPath(API_PATHS.collection, { collectionId: house.id }), {
			name: '  Apartamento ',
		});

		expect(collectionSchema.parse(renamed.json()).name).toBe('Apartamento');
		expect(
			(await actions.send(ana, 'DELETE', fillPath(API_PATHS.collection, { collectionId: house.id }))).statusCode,
		).toBe(204);
		expect(collectionListSchema.parse((await actions.send(ana, 'GET', API_PATHS.collections)).json()).items).toEqual(
			[],
		);
	});

	it('keeps collections to their owner, and stops at the limit', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const rent = await actions.uploadFile(ana, ana.rootFolderId, 'aluguel.pdf', SAMPLE_FILES.pdf);
		const house = await createCollection(ana, 'Casa');
		const his = await createCollection(bruno, 'Dele');

		expect(
			(await actions.send(bruno, 'GET', fillPath(API_PATHS.collectionItems, { collectionId: house.id }))).statusCode,
		).toBe(404);
		expect((await actions.send(bruno, 'PUT', itemPath(house.id, rent.id))).statusCode).toBe(404);
		// His collection, her file: still no.
		expect((await actions.send(bruno, 'PUT', itemPath(his.id, rent.id))).statusCode).toBe(404);
		expect((await actions.send(ana, 'PUT', itemPath(house.id, ana.rootFolderId))).statusCode).toBe(404);

		for (let index = 1; index < MAX_COLLECTIONS; index += 1) {
			await createCollection(ana, `Coleção ${String(index)}`);
		}

		expect(errorCodeOf(await actions.send(ana, 'POST', API_PATHS.collections, { name: 'Uma a mais' }))).toBe(
			'collection_limit_reached',
		);

		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');

		expect(
			errorCodeOf(await actions.send(ana, 'POST', fillPath(API_PATHS.folderCollection, { folderId: trip.id }))),
		).toBe('collection_limit_reached');
	});

	it('counts the items it shows, and takes again one already in a full collection as a no-op', async () => {
		const house = await createCollection(ana, 'Casa');
		const rent = await actions.uploadFile(ana, ana.rootFolderId, 'aluguel.pdf', SAMPLE_FILES.pdf);
		const old = await actions.uploadFile(ana, ana.rootFolderId, 'antigo.pdf', SAMPLE_FILES.pdf);
		const extra = await actions.uploadFile(ana, ana.rootFolderId, 'extra.pdf', SAMPLE_FILES.pdf);
		// The rest of the places taken by folders straight in the database: through the API it would
		// take a request for each.
		const fillWithFolders = `
			with made as (
				insert into nodes (owner_id, parent_id, kind, name)
				select $1, $2, 'folder', 'Pasta ' || n from generate_series(1, $3) as n
				returning id, name
			)
			insert into collection_items (collection_id, node_id, position)
			select $4, id, 100 + substring(name from 7)::int from made`;

		await actions.send(ana, 'PUT', itemPath(house.id, rent.id));
		await actions.send(ana, 'PUT', itemPath(house.id, old.id));
		await testApp.database.pool.query(fillWithFolders, [ana.id, ana.rootFolderId, MAX_COLLECTION_ITEMS - 2, house.id]);

		const before = await testApp.database.pool.query('select updated_at from collections where id = $1', [house.id]);
		const again = await actions.send(ana, 'PUT', itemPath(house.id, rent.id));
		const after = await testApp.database.pool.query('select updated_at from collections where id = $1', [house.id]);

		expect(again.statusCode).toBe(200);
		expect(after.rows[0]).toEqual(before.rows[0]);
		expect(errorCodeOf(await actions.send(ana, 'PUT', itemPath(house.id, extra.id)))).toBe('collection_full');

		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: old.id }));

		expect((await actions.send(ana, 'PUT', itemPath(house.id, extra.id))).statusCode).toBe(200);
	});
});
