import type { LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	copyJobSchema,
	fillPath,
	nodeCopySchema,
	nodeIdSchema,
	trashedNodeResponseSchema,
	userIdSchema,
	type CopyJob,
	type FileDto,
	type FolderDto,
	type NodeCopy,
} from '@archeion/shared';

import { buildCopyFolder } from '../../../application/copies/copyFolder';
import { COPY_SETTINGS, type CopySettings } from '../../../application/copies/copyPolicy';
import type { OwnedFolder } from '../../../application/shared/ownedTarget';
import { buildRepositories } from '../../../composition/repositories';
import { CopyTooLargeError } from '../../../domain/errors';
import { newNodeId } from '../../../domain/nodes/newNodeId';
import { newStorageKey } from '../../../domain/nodes/storageKey';
import { createDatabase } from '../../../infrastructure/database/database';
import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';

const TWO_ITEMS_AT_MOST: CopySettings = { ...COPY_SETTINGS, maxFolderItems: 2 };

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

	// As stored, not as a read would tell it: a job whose files went another way is closed too.
	async function storedJobStatus(jobId: string): Promise<string> {
		const result = await testApp.database.pool.query<{ status: string }>('select status from copy_jobs where id = $1', [
			jobId,
		]);

		return result.rows[0]?.status ?? 'missing';
	}

	// The pending copies of a folder copy the worker has not reached yet.
	async function waitingCopies(jobId: string): Promise<ReadonlyArray<string>> {
		const result = await testApp.database.pool.query<{ node_id: string }>(
			'select node_id from copy_job_items where job_id = $1',
			[jobId],
		);

		return result.rows.map((row) => row.node_id);
	}

	// The worker's rounds until no file of a copy waits.
	async function runWorker(): Promise<void> {
		const tasks = testApp.workerTasks();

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

		expect(await storedJobStatus(copied.job.id)).toBe('done');

		await runWorker();

		expect((await readJob(copied.job.id)).status).toBe('done');
	});

	it('closes a copy whose waiting files a new upload released as abandoned', async () => {
		const { trip } = await tripFolder();
		const copied = await copyOrFail(trip.id, 202);

		if (copied.kind !== 'folder') {
			throw new Error('A folder copy answers a folder');
		}

		await testApp.database.pool.query(
			`update nodes set upload_expires_at = now() - interval '2 hours' where status = 'pending'`,
		);
		await actions.uploadFile(ana, ana.rootFolderId, 'novo.pdf', SAMPLE_FILES.pdf);

		expect(await waitingCopies(copied.job.id)).toEqual([]);
		expect(await storedJobStatus(copied.job.id)).toBe('done');
	});

	it('closes a copy whose last waiting file is discarded', async () => {
		const { trip } = await tripFolder();
		const copied = await copyOrFail(trip.id, 202);

		if (copied.kind !== 'folder') {
			throw new Error('A folder copy answers a folder');
		}

		for (const uploadId of await waitingCopies(copied.job.id)) {
			expect((await actions.send(ana, 'DELETE', fillPath(API_PATHS.upload, { uploadId }))).statusCode).toBe(204);
		}

		expect(await storedJobStatus(copied.job.id)).toBe('done');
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

		expect(copied).toMatchObject({
			kind: 'folder',
			folder: { name: 'Vazia (2)' },
			job: { status: 'done', totalFiles: 0 },
		});
	});

	it('copies nothing of another person, nor the root folder, nor what is in the trash', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const report = await actions.uploadFile(ana, ana.rootFolderId, 'relatório.pdf', SAMPLE_FILES.pdf);
		const trashed = await actions.uploadFile(ana, ana.rootFolderId, 'velho.pdf', SAMPLE_FILES.pdf);

		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: trashed.id }));

		expect((await copy(bruno, report.id)).statusCode).toBe(404);
		expect(errorCodeOf(await copy(ana, ana.rootFolderId))).toBe('root_folder_immutable');
		expect((await copy(ana, trashed.id)).statusCode).toBe(404);
		expect(
			(await actions.send(bruno, 'GET', fillPath(API_PATHS.copyJob, { jobId: '01900000-0000-7000-8000-0000000000ee' })))
				.statusCode,
		).toBe(404);
	});

	it('refuses a folder with more inside than one copy takes, and changes nothing', async () => {
		const { trip } = await tripFolder();
		const before = await actions.readUsage(ana);
		const { transact } = buildRepositories(createDatabase(testApp.database.pool));
		const copyFolder = buildCopyFolder({
			transact,
			identities: { newNodeId, newStorageKey },
			settings: TWO_ITEMS_AT_MOST,
		});
		const command: OwnedFolder = { ownerId: userIdSchema.parse(ana.id), folderId: nodeIdSchema.parse(trip.id) };

		await expect(copyFolder(command)).rejects.toBeInstanceOf(CopyTooLargeError);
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
