import type { LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	downloadLinkSchema,
	fileSchema,
	fileVersionListSchema,
	fillPath,
	MAX_FILE_VERSIONS,
	nodeActivitySchema,
	uploadTicketSchema,
	USER_QUOTA_BYTES,
	versionTextsSchema,
	type FileDto,
	type FileVersionList,
} from '@archeion/shared';

import { type WorkerTasks } from '../../../composition/workerTasks';
import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';
import { wordDocumentWith } from '../../../test/sampleFiles';

const STORAGE_ACCEPTED = 204;

// Text of a given length, so each content is told apart by its size.
function textOf(length: number): Uint8Array {
	return new TextEncoder().encode('x'.repeat(length));
}

describe('versions of a file', () => {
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

	async function listVersions(person: Person, fileId: string): Promise<FileVersionList> {
		const response = await actions.send(person, 'GET', fillPath(API_PATHS.fileVersions, { fileId }));

		expect(response.statusCode).toBe(200);

		return fileVersionListSchema.parse(response.json());
	}

	function versionPath(path: string, fileId: string, versionId: string): string {
		return fillPath(path, { fileId, versionId });
	}

	// A new content for the file by its id, over the version the editor read: the ticket, the bytes, the completion.
	async function sendNewContent(person: Person, file: FileDto, bytes: Uint8Array): Promise<LightMyRequestResponse> {
		const payload = { sizeBytes: bytes.length, baseUpdatedAt: file.updatedAt };
		const start = await actions.send(person, 'POST', fillPath(API_PATHS.fileUploads, { fileId: file.id }), payload);

		if (start.statusCode !== 201) {
			return start;
		}

		const ticket = uploadTicketSchema.parse(start.json());

		expect(await testApp.storage.postToStorage(ticket, bytes)).toBe(STORAGE_ACCEPTED);

		return actions.send(person, 'POST', fillPath(API_PATHS.uploadComplete, { uploadId: ticket.uploadId }));
	}

	it('keeps the old content as a version when an upload replaces the file, and counts its bytes', async () => {
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(10));
		const firstKey = await actions.storageKeyOf(file.id);
		const replaced = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(25), 'replace');

		expect(replaced).toMatchObject({ id: file.id, sizeBytes: 25 });
		expect((await listVersions(ana, file.id)).items.map((version) => version.sizeBytes)).toEqual([10]);
		expect(await actions.storageKeyOf(file.id)).not.toBe(firstKey);
		expect(await actions.readUsage(ana)).toEqual({ itemCount: 1, usedBytes: 35, reservedBytes: 0 });

		const activity = nodeActivitySchema.parse(
			(await actions.send(ana, 'GET', fillPath(API_PATHS.nodeActivity, { nodeId: file.id }))).json(),
		);

		expect(activity.items.map((event) => event.kind)).toEqual(['updated', 'created']);
	});

	it('answers a retried completion of a replacing upload with the file', async () => {
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(10));
		const start = await actions.send(ana, 'POST', API_PATHS.uploads, {
			parentId: ana.rootFolderId,
			name: 'notas.txt',
			sizeBytes: 20,
			onConflict: 'replace',
		});
		const ticket = uploadTicketSchema.parse(start.json());

		expect(await testApp.storage.postToStorage(ticket, textOf(20))).toBe(STORAGE_ACCEPTED);

		const completePath = fillPath(API_PATHS.uploadComplete, { uploadId: ticket.uploadId });
		const first = await actions.send(ana, 'POST', completePath);
		const retry = await actions.send(ana, 'POST', completePath);

		expect(fileSchema.parse(first.json()).id).toBe(file.id);
		expect(retry.statusCode).toBe(200);
		expect(fileSchema.parse(retry.json())).toMatchObject({ id: file.id, sizeBytes: 20 });
		expect((await listVersions(ana, file.id)).items).toHaveLength(1);
	});

	it('restores a version, keeping the content it replaces as the newest version', async () => {
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(10));

		await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(20), 'replace');
		const [oldest] = (await listVersions(ana, file.id)).items;

		const restored = await actions.send(
			ana,
			'POST',
			versionPath(API_PATHS.fileVersionRestore, file.id, oldest?.id ?? ''),
		);

		expect(restored.statusCode).toBe(200);
		expect(fileSchema.parse(restored.json())).toMatchObject({ id: file.id, sizeBytes: 10 });
		expect((await listVersions(ana, file.id)).items.map((version) => version.sizeBytes)).toEqual([20]);
		expect((await actions.readUsage(ana)).usedBytes).toBe(30);
	});

	it('downloads a version under the name of the file', async () => {
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(10));

		await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(20), 'replace');
		const [version] = (await listVersions(ana, file.id)).items;

		const response = await actions.send(
			ana,
			'GET',
			versionPath(API_PATHS.fileVersionDownload, file.id, version?.id ?? ''),
		);
		const download = await fetch(downloadLinkSchema.parse(response.json()).url);

		expect(download.status).toBe(200);
		expect((await download.arrayBuffer()).byteLength).toBe(10);
		expect(download.headers.get('content-disposition')).toContain('notas.txt');
	});

	it('deletes a version for good, giving its bytes back and removing its object', async () => {
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(10));
		const firstKey = await actions.storageKeyOf(file.id);

		await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(20), 'replace');
		const [version] = (await listVersions(ana, file.id)).items;

		const response = await actions.send(ana, 'DELETE', versionPath(API_PATHS.fileVersion, file.id, version?.id ?? ''));

		expect(response.statusCode).toBe(204);
		expect((await listVersions(ana, file.id)).items).toEqual([]);
		expect((await actions.readUsage(ana)).usedBytes).toBe(20);
		expect(await testApp.storage.readPublished(firstKey)).toBeNull();
	});

	it(`keeps the newest ${String(MAX_FILE_VERSIONS)} versions only`, async () => {
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(1));

		for (let size = 2; size <= MAX_FILE_VERSIONS + 2; size += 1) {
			await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(size), 'replace');
		}

		const sizes = (await listVersions(ana, file.id)).items.map((version) => version.sizeBytes);

		expect(sizes).toHaveLength(MAX_FILE_VERSIONS);
		expect(sizes[0]).toBe(MAX_FILE_VERSIONS + 1);
		expect(sizes.at(-1)).toBe(2);
	});

	it('empties the versions with the file from the trash', async () => {
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(10));
		const firstKey = await actions.storageKeyOf(file.id);

		await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(20), 'replace');

		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: file.id }));

		expect((await actions.send(ana, 'GET', fillPath(API_PATHS.fileVersions, { fileId: file.id }))).statusCode).toBe(
			404,
		);

		await actions.send(ana, 'POST', API_PATHS.trashEmpty);

		expect(await actions.readUsage(ana)).toEqual({ itemCount: 0, usedBytes: 0, reservedBytes: 0 });
		expect(await testApp.storage.readPublished(firstKey)).toBeNull();
	});

	it('makes the upload a file of its own when the file it replaces went to the trash meanwhile', async () => {
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(10));
		const start = await actions.send(ana, 'POST', API_PATHS.uploads, {
			parentId: ana.rootFolderId,
			name: 'notas.txt',
			sizeBytes: 20,
			onConflict: 'replace',
		});
		const ticket = uploadTicketSchema.parse(start.json());

		await testApp.storage.postToStorage(ticket, textOf(20));
		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: file.id }));

		const completed = fileSchema.parse(
			(await actions.send(ana, 'POST', fillPath(API_PATHS.uploadComplete, { uploadId: ticket.uploadId }))).json(),
		);

		expect(completed.id).not.toBe(file.id);
		expect(await actions.listNames(ana, ana.rootFolderId)).toEqual(['file:notas.txt']);
		expect(await actions.readUsage(ana)).toEqual({ itemCount: 2, usedBytes: 30, reservedBytes: 0 });
	});

	it('answers 404 for the versions of someone else', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(10));

		await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(20), 'replace');
		const [version] = (await listVersions(ana, file.id)).items;
		const versionId = version?.id ?? '';

		expect((await actions.send(bruno, 'GET', fillPath(API_PATHS.fileVersions, { fileId: file.id }))).statusCode).toBe(
			404,
		);
		expect(
			(await actions.send(bruno, 'GET', versionPath(API_PATHS.fileVersionDownload, file.id, versionId))).statusCode,
		).toBe(404);
		expect(
			(await actions.send(bruno, 'POST', versionPath(API_PATHS.fileVersionRestore, file.id, versionId))).statusCode,
		).toBe(404);
		expect(
			(await actions.send(bruno, 'DELETE', versionPath(API_PATHS.fileVersion, file.id, versionId))).statusCode,
		).toBe(404);
		expect((await listVersions(ana, file.id)).items).toHaveLength(1);
	});

	it('saves a new content by the file id, wherever the file went and whatever it is called now', async () => {
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(10));
		const archive = await actions.createFolder(ana, ana.rootFolderId, 'Arquivo');

		const moved = await actions.send(ana, 'PATCH', fillPath(API_PATHS.node, { nodeId: file.id }), {
			name: 'ideias.txt',
			parentId: archive.id,
		});
		// What now holds the old name and folder must not take the text.
		const newcomer = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(5));

		const response = await sendNewContent(ana, fileSchema.parse(moved.json()), textOf(20));

		expect(response.statusCode).toBe(200);
		expect(fileSchema.parse(response.json())).toMatchObject({
			id: file.id,
			name: 'ideias.txt',
			parentId: archive.id,
			sizeBytes: 20,
		});
		expect((await listVersions(ana, file.id)).items.map((version) => version.sizeBytes)).toEqual([10]);
		expect((await listVersions(ana, newcomer.id)).items).toEqual([]);
		expect(await actions.listNames(ana, ana.rootFolderId)).toEqual(['folder:Arquivo', 'file:notas.txt']);
		expect(await actions.readUsage(ana)).toEqual({ itemCount: 3, usedBytes: 35, reservedBytes: 0 });
	});

	it('refuses a new content past the quota, holding nothing', async () => {
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(10));

		await testApp.database.pool.query('update users set used_bytes = $1 where id = $2', [USER_QUOTA_BYTES, ana.id]);

		expect(errorCodeOf(await sendNewContent(ana, file, textOf(20)))).toBe('quota_exceeded');
		expect(await actions.readUsage(ana)).toEqual({ itemCount: 1, usedBytes: USER_QUOTA_BYTES, reservedBytes: 0 });
	});

	it('answers 404 for a new content of a file in the trash or of someone else, holding nothing', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(10));
		const trashed = await actions.uploadFile(ana, ana.rootFolderId, 'velho.txt', textOf(10));

		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: trashed.id }));

		const fromBruno = await sendNewContent(bruno, file, textOf(20));
		const intoTrash = await sendNewContent(ana, trashed, textOf(20));

		expect(fromBruno.statusCode).toBe(404);
		expect(errorCodeOf(intoTrash)).toBe('not_found');
		expect(await actions.readUsage(ana)).toEqual({ itemCount: 2, usedBytes: 20, reservedBytes: 0 });
	});

	it('refuses a new content over a version the file no longer has, holding nothing', async () => {
		const read = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(10));
		const meanwhile = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', textOf(15), 'replace');

		const response = await sendNewContent(ana, read, textOf(20));

		expect(response.statusCode).toBe(409);
		expect(errorCodeOf(response)).toBe('version_conflict');
		expect(await actions.storageKeyOf(read.id)).toBe(await actions.storageKeyOf(meanwhile.id));
		expect((await listVersions(ana, read.id)).items.map((version) => version.sizeBytes)).toEqual([10]);
		expect(await actions.readUsage(ana)).toEqual({ itemCount: 1, usedBytes: 25, reservedBytes: 0 });
	});
});

describe('the text of a version, as the indexer read it', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let tasks: WorkerTasks;
	let ana: Person;

	beforeEach(async () => {
		testApp = await buildTestApp();
		actions = createApiActions(testApp);
		tasks = testApp.workerTasks();
		ana = await actions.signInPerson('ana@example.com');
	});

	afterEach(async () => {
		await testApp.close();
	});

	async function indexAll(): Promise<void> {
		let round = await tasks.indexUnreadContents();

		while (round.indexed > 0) {
			expect(round.failures).toEqual([]);
			round = await tasks.indexUnreadContents();
		}
	}

	async function onlyVersionOf(fileId: string): Promise<string> {
		const response = await actions.send(ana, 'GET', fillPath(API_PATHS.fileVersions, { fileId }));
		const [version] = fileVersionListSchema.parse(response.json()).items;

		if (version === undefined) {
			throw new Error('The file has no version');
		}

		return version.id;
	}

	function readTexts(person: Person, fileId: string, versionId: string): Promise<LightMyRequestResponse> {
		return actions.send(person, 'GET', fillPath(API_PATHS.fileVersionTexts, { fileId, versionId }));
	}

	it('keeps what was read of a Word document when a new content replaces it, beside the new text', async () => {
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'carta.docx', wordDocumentWith(['Prazo de 30 dias.']));

		await indexAll();
		await actions.uploadFile(ana, ana.rootFolderId, 'carta.docx', wordDocumentWith(['Prazo de 45 dias.']), 'replace');
		await indexAll();

		const response = await readTexts(ana, file.id, await onlyVersionOf(file.id));

		expect(response.statusCode).toBe(200);
		expect(versionTextsSchema.parse(response.json())).toEqual({
			earlier: 'Prazo de 30 dias.',
			current: 'Prazo de 45 dias.',
		});
	});

	it('answers no text for a version replaced before it was read, and for a current content not read yet', async () => {
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'carta.docx', wordDocumentWith(['Primeira.']));

		await actions.uploadFile(ana, ana.rootFolderId, 'carta.docx', wordDocumentWith(['Segunda.']), 'replace');

		const response = await readTexts(ana, file.id, await onlyVersionOf(file.id));

		expect(versionTextsSchema.parse(response.json())).toEqual({ earlier: null, current: null });
	});

	it('answers 404 for the texts of a version of someone else', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'carta.docx', wordDocumentWith(['Primeira.']));

		await actions.uploadFile(ana, ana.rootFolderId, 'carta.docx', wordDocumentWith(['Segunda.']), 'replace');

		const response = await readTexts(bruno, file.id, await onlyVersionOf(file.id));

		expect(response.statusCode).toBe(404);
	});
});
