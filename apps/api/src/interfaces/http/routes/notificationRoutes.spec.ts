import type { LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	collectionSchema,
	createdAlbumLinkSchema,
	createdShareLinkSchema,
	createdUploadLinkSchema,
	fillApiPath,
	notificationListSchema,
	uploadTicketSchema,
	type NotificationList,
} from '@archeion/shared';

import { createApiActions, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, SAME_ORIGIN, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';

const STORAGE_ACCEPTED = 204;
const ONE_HOUR_SECONDS = 3600;
const ONE_WEEK_SECONDS = 7 * 86_400;

describe('notifications', () => {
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

	async function readNotifications(person: Person): Promise<NotificationList> {
		const response = await actions.send(person, 'GET', API_PATHS.notifications);

		expect(response.statusCode).toBe(200);

		return notificationListSchema.parse(response.json());
	}

	// Someone without a session, from the app's public pages.
	function publicPost(url: string, payload: object): Promise<LightMyRequestResponse> {
		return testApp.app.inject({ method: 'POST', url, headers: SAME_ORIGIN, payload });
	}

	async function shareFile(fileId: string, expiresInSeconds: number): Promise<string> {
		const created = await actions.send(ana, 'POST', fillApiPath(API_PATHS.fileShareLinks, { fileId }), { expiresInSeconds });

		return createdShareLinkSchema.parse(created.json()).token;
	}

	async function sendThroughUploadLink(folderId: string, names: ReadonlyArray<string>): Promise<void> {
		const created = await actions.send(ana, 'POST', fillApiPath(API_PATHS.folderUploadLinks, { folderId }), { expiresInSeconds: ONE_WEEK_SECONDS });
		const { token } = createdUploadLinkSchema.parse(created.json());

		for (const name of names) {
			const startPayload = { name, sizeBytes: SAMPLE_FILES.pdf.length, password: null };
			const start = await publicPost(fillApiPath(API_PATHS.publicUploadLinkUploads, { token }), startPayload);
			const ticket = uploadTicketSchema.parse(start.json());

			expect(await testApp.storage.postToStorage(ticket, SAMPLE_FILES.pdf)).toBe(STORAGE_ACCEPTED);
			expect((await publicPost(fillApiPath(API_PATHS.publicUploadLinkComplete, { token, uploadId: ticket.uploadId }), {})).statusCode).toBe(200);
		}
	}

	it('tells of a file opened through its link and of files received in a folder, new until looked at', async () => {
		const contract = await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf);
		const inbox = await actions.createFolder(ana, ana.rootFolderId, 'Recebidos');
		const token = await shareFile(contract.id, ONE_WEEK_SECONDS);

		await publicPost(fillApiPath(API_PATHS.publicShareAccess, { token }), { password: null });
		// An hour later, a visit of its own: openings close together are one line of history.
		await testApp.database.pool.query("update node_events set created_at = now() - interval '1 hour' where kind = 'link_opened'");
		await publicPost(fillApiPath(API_PATHS.publicShareAccess, { token }), { password: null });
		await sendThroughUploadLink(inbox.id, ['recibo.pdf', 'nota.pdf']);

		const before = await readNotifications(ana);

		expect(before.unreadCount).toBe(2);
		expect(before.items.map((notice) => notice.kind)).toEqual(['filesReceived', 'linkOpened']);
		expect(before.items[0]).toMatchObject({ kind: 'filesReceived', folder: { id: inbox.id, name: 'Recebidos' }, count: 2 });
		expect(before.items[1]).toMatchObject({ kind: 'linkOpened', item: { node: { id: contract.id } }, count: 2 });

		expect((await actions.send(ana, 'POST', API_PATHS.notificationsSeen)).statusCode).toBe(204);

		const after = await readNotifications(ana);

		expect(after.unreadCount).toBe(0);
		expect(after.items.every((notice) => !notice.isUnread)).toBe(true);
	});

	it('tells of a collection opened as an album, and leads to the collection', async () => {
		const collection = collectionSchema.parse((await actions.send(ana, 'POST', API_PATHS.collections, { name: 'Viagem' })).json());
		const created = await actions.send(ana, 'POST', fillApiPath(API_PATHS.collectionAlbumLinks, { collectionId: collection.id }), {
			expiresInSeconds: ONE_WEEK_SECONDS,
		});
		const { token } = createdAlbumLinkSchema.parse(created.json());

		await publicPost(fillApiPath(API_PATHS.publicAlbumAccess, { token }), { password: null });

		const list = await readNotifications(ana);

		expect(list.items).toMatchObject([{ kind: 'albumOpened', collection: { id: collection.id, name: 'Viagem' }, count: 1, isUnread: true }]);
	});

	it('counts only the album’s openings of the period, not those of before', async () => {
		const collection = collectionSchema.parse((await actions.send(ana, 'POST', API_PATHS.collections, { name: 'Viagem' })).json());
		const created = await actions.send(ana, 'POST', fillApiPath(API_PATHS.collectionAlbumLinks, { collectionId: collection.id }), {
			expiresInSeconds: ONE_WEEK_SECONDS,
		});
		const { token } = createdAlbumLinkSchema.parse(created.json());
		const accessPath = fillApiPath(API_PATHS.publicAlbumAccess, { token });
		const lastMonth = 'now() - make_interval(days => 30)';

		await publicPost(accessPath, { password: null });
		await testApp.database.pool.query(`update album_openings set opened_at = ${lastMonth}`);
		await testApp.database.pool.query(`update album_links set last_accessed_at = ${lastMonth}`);
		await publicPost(accessPath, { password: null });

		const list = await readNotifications(ana);

		expect(list.items).toMatchObject([{ kind: 'albumOpened', count: 1 }]);
	});

	it('reminds of a request for files that ends within a day, with what came so far', async () => {
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');

		await actions.send(ana, 'POST', fillApiPath(API_PATHS.folderUploadLinks, { folderId: trip.id }), { expiresInSeconds: ONE_HOUR_SECONDS });

		const list = await readNotifications(ana);

		expect(list.items).toMatchObject([{ kind: 'uploadLinkEnding', folder: { id: trip.id, name: 'Viagem' }, filesReceived: 0, isUnread: true }]);
	});

	it('warns of a link that ends within a day, first, and keeps each person’s notices to themselves', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const contract = await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf);
		const notes = await actions.uploadFile(ana, ana.rootFolderId, 'notas.pdf', SAMPLE_FILES.pdf);

		await shareFile(contract.id, ONE_HOUR_SECONDS);
		await shareFile(notes.id, ONE_WEEK_SECONDS);

		const list = await readNotifications(ana);

		expect(list.items).toHaveLength(1);
		expect(list.items[0]).toMatchObject({ kind: 'linkExpiring', item: { node: { id: contract.id } }, isUnread: true });
		expect((await readNotifications(bruno)).items).toEqual([]);
	});
});
