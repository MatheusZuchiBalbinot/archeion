import type { LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	albumAccessSchema,
	albumLinkListSchema,
	API_PATHS,
	collectionSchema,
	createdAlbumLinkSchema,
	fillPath,
	MAX_ALBUM_FILES,
	publicAlbumSchema,
	type CollectionDto,
	type CreatedAlbumLink,
} from '@archeion/shared';

import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, SAME_ORIGIN, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';

const ONE_WEEK_SECONDS = 7 * 86_400;
const MADE_UP_TOKEN = 'A'.repeat(43);

describe('albums', () => {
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

	async function albumOf(name: string, fileNames: ReadonlyArray<string>): Promise<CollectionDto> {
		const collection = collectionSchema.parse(
			(await actions.send(ana, 'POST', API_PATHS.collections, { name })).json(),
		);
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');

		await actions.send(
			ana,
			'PUT',
			fillPath(API_PATHS.collectionItem, { collectionId: collection.id, nodeId: trip.id }),
		);

		for (const fileName of fileNames) {
			const photo = await actions.uploadFile(ana, trip.id, fileName, SAMPLE_FILES.png);

			await actions.send(
				ana,
				'PUT',
				fillPath(API_PATHS.collectionItem, { collectionId: collection.id, nodeId: photo.id }),
			);
		}

		return collection;
	}

	async function shareAlbum(collectionId: string, password: string | null = null): Promise<CreatedAlbumLink> {
		const linkRequest = { expiresInSeconds: ONE_WEEK_SECONDS, password };
		const response = await actions.send(
			ana,
			'POST',
			fillPath(API_PATHS.collectionAlbumLinks, { collectionId }),
			linkRequest,
		);

		expect(response.statusCode).toBe(201);

		return createdAlbumLinkSchema.parse(response.json());
	}

	function describeAlbum(token: string): Promise<LightMyRequestResponse> {
		return testApp.app.inject({ method: 'GET', url: fillPath(API_PATHS.publicAlbum, { token }) });
	}

	function openAlbum(token: string, password: string | null = null): Promise<LightMyRequestResponse> {
		return testApp.app.inject({
			method: 'POST',
			url: fillPath(API_PATHS.publicAlbumAccess, { token }),
			headers: SAME_ORIGIN,
			payload: { password },
		});
	}

	it('shows a collection’s files through its link, each with a short link to its bytes, and not its folders', async () => {
		const album = await albumOf('Praia 2026', ['praia.png', 'pôr do sol.png']);
		const { token } = await shareAlbum(album.id);

		expect(publicAlbumSchema.parse((await describeAlbum(token)).json())).toEqual({
			name: 'Praia 2026',
			requiresPassword: false,
		});

		const opened = albumAccessSchema.parse((await openAlbum(token)).json());

		expect(opened.name).toBe('Praia 2026');
		// In the collection's own order: as they were added.
		expect(opened.files.map((file) => file.name)).toEqual(['praia.png', 'pôr do sol.png']);
		expect(opened).toMatchObject({ description: null, coverId: null });
		expect(opened.files[0]?.url).toMatch(/^https?:\/\//);

		const links = albumLinkListSchema.parse(
			(await actions.send(ana, 'GET', fillPath(API_PATHS.collectionAlbumLinks, { collectionId: album.id }))).json(),
		);

		expect(links.items).toMatchObject([{ hasPassword: false, accessCount: 1 }]);
	});

	it('shows its files even when more folders than the album holds come before them in the collection', async () => {
		const album = await albumOf('Muitas pastas', ['praia.png']);
		const { token } = await shareAlbum(album.id);
		// Folders put first in the person's order, past what an album shows, straight in the database:
		// through the API it would take a request for each.
		const putFoldersFirst = `
			with made as (
				insert into nodes (owner_id, parent_id, kind, name)
				select $1, $2, 'folder', 'Pasta ' || n from generate_series(1, $3) as n
				returning id, name
			)
			insert into collection_items (collection_id, node_id, position)
			select $4, id, -substring(name from 7)::int from made`;

		await testApp.database.pool.query(putFoldersFirst, [ana.id, ana.rootFolderId, MAX_ALBUM_FILES, album.id]);

		const opened = albumAccessSchema.parse((await openAlbum(token)).json());

		expect(opened.files.map((file) => file.name)).toEqual(['praia.png']);
	});

	it('gives fresh links when asked again within the same visit, counting the opening once', async () => {
		const album = await albumOf('Praia', ['praia.png']);
		const { token } = await shareAlbum(album.id);
		const linksPath = fillPath(API_PATHS.collectionAlbumLinks, { collectionId: album.id });

		expect(albumAccessSchema.parse((await openAlbum(token)).json()).files).toHaveLength(1);
		expect(albumAccessSchema.parse((await openAlbum(token)).json()).files).toHaveLength(1);
		expect(albumLinkListSchema.parse((await actions.send(ana, 'GET', linksPath)).json()).items).toMatchObject([
			{ accessCount: 1 },
		]);

		// Once the quiet stretch has passed, it is another opening.
		await testApp.database.pool.query(`update album_links set last_accessed_at = now() - interval '1 hour'`);
		await openAlbum(token);

		expect(albumLinkListSchema.parse((await actions.send(ana, 'GET', linksPath)).json()).items).toMatchObject([
			{ accessCount: 2 },
		]);
	});

	it('asks for the password of a link that has one, and answers the same 404 for any link that does not work', async () => {
		const album = await albumOf('Família', ['ceia.png']);
		const { token, link } = await shareAlbum(album.id, 'segredo123');

		// Not even the album's name before the right password.
		expect((await describeAlbum(token)).json()).toEqual({ requiresPassword: true });
		expect(errorCodeOf(await openAlbum(token))).toBe('share_password_invalid');
		expect(errorCodeOf(await openAlbum(token, 'errada123'))).toBe('share_password_invalid');
		expect((await openAlbum(token, 'segredo123')).statusCode).toBe(200);

		await actions.send(ana, 'POST', fillPath(API_PATHS.albumLinkRevoke, { linkId: link.id }));

		expect((await describeAlbum(token)).statusCode).toBe(404);
		expect((await openAlbum(token, 'segredo123')).statusCode).toBe(404);
		expect((await describeAlbum(MADE_UP_TOKEN)).statusCode).toBe(404);
	});

	it('ends the links with the collection, and keeps a collection’s links to its owner', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const album = await albumOf('Praia', ['praia.png']);
		const { token } = await shareAlbum(album.id);
		const linksPath = fillPath(API_PATHS.collectionAlbumLinks, { collectionId: album.id });

		expect((await actions.send(bruno, 'GET', linksPath)).statusCode).toBe(404);
		expect((await actions.send(bruno, 'POST', linksPath, { expiresInSeconds: ONE_WEEK_SECONDS })).statusCode).toBe(404);

		await actions.send(ana, 'DELETE', fillPath(API_PATHS.collection, { collectionId: album.id }));

		const audit = await testApp.database.pool.query(
			`select count(*)::int as total from audit_events where action = 'album_link_revoked'`,
		);

		expect((await describeAlbum(token)).statusCode).toBe(404);
		expect(audit.rows[0]?.total).toBe(1);
	});
});
