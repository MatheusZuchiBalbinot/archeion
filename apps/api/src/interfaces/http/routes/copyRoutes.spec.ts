import type { LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	copyJobSchema,
	fillPath,
	MAX_ITEMS_PER_USER,
	nodeCopySchema,
	nodeIdSchema,
	trashedNodeResponseSchema,
	USER_QUOTA_BYTES,
	userIdSchema,
	type CopyJob,
	type FileDto,
	type FolderDto,
	type NodeCopy,
} from '@archeion/shared';

import { COPY_EXPIRES_IN_SECONDS } from '../../../application/copies/copyPolicy';
import { buildWorkerTasks } from '../../../composition/workerTasks';
import { CopyTooLargeError } from '../../../domain/errors';
import { newStorageKey } from '../../../domain/nodes/storageKey';
import { createDatabase } from '../../../infrastructure/database/database';
import { createCopyRepository } from '../../../infrastructure/database/drizzleCopyRepository';
import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, QUIET_FAILURE_LOG, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';

const LIMITS = { itemLimit: MAX_ITEMS_PER_USER, quotaBytes: USER_QUOTA_BYTES, expiresInSeconds: COPY_EXPIRES_IN_SECONDS };

describe('copies', () => {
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

	function copy(person: Person, nodeId: string): Promise<LightMyRequestResponse> {
		return actions.send(person, 'POST', fillPath(API_PATHS.nodeCopy, { nodeId }));
	}

	async function copyOrFail(nodeId: string, status: number): Promise<NodeCopy> {
		const response = await copy(ana, nodeId);

		expect(response.statusCode).toBe(status);

		return nodeCopySchema.parse(response.json());
	}

	async function readJob(jobId: string): Promise<CopyJob> {
		return copyJobSchema.parse((await actions.send(ana, 'GET', fillPath(API_PATHS.copyJob, { jobId }))).json());
	}

	// The worker's rounds until no file of a copy waits.
	async function runWorker(): Promise<void> {
		const tasks = buildWorkerTasks({
			pool: testApp.database.pool,
			storage: testApp.storage.storage,
			contentSigner: testApp.storage.signer,
			failureLog: QUIET_FAILURE_LOG,
		});

		while ((await tasks.runCopyJobs()).status !== 'idle') {
			// Each round copies one file.
		}
	}

	async function tripFolder(): Promise<{ readonly trip: FolderDto; readonly photo: FileDto; readonly plan: FileDto }> {
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');
		const photos = await actions.createFolder(ana, trip.id, 'Fotos');
		const photo = await actions.uploadFile(ana, photos.id, 'praia.png', SAMPLE_FILES.png);
		const plan = await actions.uploadFile(ana, trip.id, 'roteiro.pdf', SAMPLE_FILES.pdf);

		return { trip, photo, plan };
	}

	it('copies a file beside it, its bytes copied in storage and counted in the space', async () => {
		const report = await actions.uploadFile(ana, ana.rootFolderId, 'relatório.pdf', SAMPLE_FILES.pdf);
		const before = await actions.readUsage(ana);
		const copied = await copyOrFail(report.id, 201);

		if (copied.kind !== 'file') {
			throw new Error('A file copy answers a file');
		}

		const stored = await testApp.storage.readPublished(await actions.storageKeyOf(copied.file.id));

		expect(copied.file.name).toBe('relatório (2).pdf');
		expect(copied.file.contentType).toBe(report.contentType);
		expect(stored?.bytes).toEqual(SAMPLE_FILES.pdf);
		expect(await actions.storageKeyOf(copied.file.id)).not.toBe(await actions.storageKeyOf(report.id));
		expect(await actions.readUsage(ana)).toEqual({
			itemCount: before.itemCount + 1,
			usedBytes: before.usedBytes + report.sizeBytes,
			reservedBytes: 0,
		});
		expect(await actions.listNames(ana, ana.rootFolderId)).toEqual(['file:relatório (2).pdf', 'file:relatório.pdf']);
	});

	it('makes a folder copy at once with its subfolders, and its files as the worker copies them', async () => {
		const { trip } = await tripFolder();
		const before = await actions.readUsage(ana);
		const copied = await copyOrFail(trip.id, 202);

		if (copied.kind !== 'folder') {
			throw new Error('A folder copy answers a folder');
		}

		expect(copied.folder.name).toBe('Viagem (2)');
		expect(copied.job).toMatchObject({ status: 'copying', totalFiles: 2, copiedFiles: 0, failedFiles: 0 });
		expect(await actions.listNames(ana, copied.folder.id)).toEqual(['folder:Fotos']);

		await runWorker();

		const job = await readJob(copied.job.id);

		expect(job).toMatchObject({ status: 'done', totalFiles: 2, copiedFiles: 2, failedFiles: 0 });
		expect(await actions.listNames(ana, copied.folder.id)).toEqual(['folder:Fotos', 'file:roteiro.pdf']);
		expect(await actions.readUsage(ana)).toEqual({
			itemCount: before.itemCount + 4,
			usedBytes: before.usedBytes + SAMPLE_FILES.png.length + SAMPLE_FILES.pdf.length,
			reservedBytes: 0,
		});
	});

	it('gives up a file whose original is gone before the worker reaches it, and gives its space back', async () => {
		const { trip, plan } = await tripFolder();
		const before = await actions.readUsage(ana);
		const copied = await copyOrFail(trip.id, 202);

		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: plan.id }));
		await actions.send(ana, 'POST', API_PATHS.trashEmpty);
		await runWorker();

		if (copied.kind !== 'folder') {
			throw new Error('A folder copy answers a folder');
		}

		expect(await readJob(copied.job.id)).toMatchObject({ status: 'done', copiedFiles: 1, failedFiles: 1 });
		expect(await actions.listNames(ana, copied.folder.id)).toEqual(['folder:Fotos']);
		expect((await actions.readUsage(ana)).reservedBytes).toBe(0);
		expect((await actions.readUsage(ana)).itemCount).toBe(before.itemCount - 1 + 3);
	});

	// Emptying the trash takes the copy's waiting files with their rows: none is left to finish it.
	it('says a copy is done once its files are gone from the trash before the worker reached them', async () => {
		const { trip } = await tripFolder();
		const copied = await copyOrFail(trip.id, 202);

		if (copied.kind !== 'folder') {
			throw new Error('A folder copy answers a folder');
		}

		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: copied.folder.id }));
		await actions.send(ana, 'POST', API_PATHS.trashEmpty);
		await runWorker();

		expect((await readJob(copied.job.id)).status).toBe('done');
	});

	// Trashed while it runs, the copy waits in the trash with its files pending; restored, it goes on.
	it('leaves a copy sent to the trash whole, and finishes it once it is restored', async () => {
		const { trip } = await tripFolder();
		const copied = await copyOrFail(trip.id, 202);

		if (copied.kind !== 'folder') {
			throw new Error('A folder copy answers a folder');
		}

		const trashed = await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: copied.folder.id }));
		const { batchId } = trashedNodeResponseSchema.parse(trashed.json());

		await runWorker();
		expect((await readJob(copied.job.id)).status).toBe('copying');

		await actions.send(ana, 'POST', API_PATHS.trashRestore, { items: [{ batchId }] });
		await runWorker();

		expect(await readJob(copied.job.id)).toMatchObject({ status: 'done', failedFiles: 0 });
		expect(await actions.listNames(ana, copied.folder.id)).toEqual(await actions.listNames(ana, trip.id));
	});

	it('copies an empty folder as a job already done', async () => {
		const empty = await actions.createFolder(ana, ana.rootFolderId, 'Vazia');
		const copied = await copyOrFail(empty.id, 202);

		expect(copied).toMatchObject({ kind: 'folder', folder: { name: 'Vazia (2)' }, job: { status: 'done', totalFiles: 0 } });
	});

	it('copies nothing of another person, nor the root folder, nor what is in the trash', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const report = await actions.uploadFile(ana, ana.rootFolderId, 'relatório.pdf', SAMPLE_FILES.pdf);
		const trashed = await actions.uploadFile(ana, ana.rootFolderId, 'velho.pdf', SAMPLE_FILES.pdf);

		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: trashed.id }));

		expect((await copy(bruno, report.id)).statusCode).toBe(404);
		expect(errorCodeOf(await copy(ana, ana.rootFolderId))).toBe('root_folder_immutable');
		expect((await copy(ana, trashed.id)).statusCode).toBe(404);
		expect((await actions.send(bruno, 'GET', fillPath(API_PATHS.copyJob, { jobId: '01900000-0000-7000-8000-0000000000ee' }))).statusCode).toBe(404);
	});

	it('refuses a folder with more inside than one copy takes, and changes nothing', async () => {
		const { trip } = await tripFolder();
		const before = await actions.readUsage(ana);
		const copies = createCopyRepository(createDatabase(testApp.database.pool));
		const tooLarge = { ownerId: userIdSchema.parse(ana.id), folderId: nodeIdSchema.parse(trip.id), maxItems: 2, newStorageKey, ...LIMITS };

		await expect(copies.createFolderCopy(tooLarge)).rejects.toBeInstanceOf(CopyTooLargeError);
		expect(await actions.readUsage(ana)).toEqual(before);
		expect(await actions.listNames(ana, ana.rootFolderId)).toEqual(['folder:Viagem']);
	});

	it('refuses a copy past the quota and changes nothing', async () => {
		const report = await actions.uploadFile(ana, ana.rootFolderId, 'relatório.pdf', SAMPLE_FILES.pdf);

		await testApp.database.pool.query('update users set used_bytes = $2 where id = $1', [ana.id, 999_999_999]);

		expect(errorCodeOf(await copy(ana, report.id))).toBe('quota_exceeded');
		expect(await actions.listNames(ana, ana.rootFolderId)).toEqual(['file:relatório.pdf']);
	});
});
