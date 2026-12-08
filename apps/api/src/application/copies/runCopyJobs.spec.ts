import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillPath, MAX_FILE_VERSIONS, nodeCopySchema } from '@archeion/shared';

import { createDatabase } from '../../infrastructure/database/database';
import { createCopyRepository } from '../../infrastructure/database/drizzleCopyRepository';
import { createUploadRepository } from '../../infrastructure/database/drizzleUploadRepository';
import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { SAMPLE_FILES } from '../../test/sampleFiles';
import { COPY_RECLAIM_AFTER_SECONDS } from './copyPolicy';
import type { ClaimedCopyItem } from './copyRepository';
import { buildRunCopyJobs } from './runCopyJobs';

const TRANSIENT_FAILURE = 'connection terminated unexpectedly';

describe('runCopyJobs', () => {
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

	// A folder with one file, copied: the copy's file waits for the worker.
	async function copyFolderWithAFile(): Promise<string> {
		const folder = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');

		await actions.uploadFile(ana, folder.id, 'roteiro.pdf', SAMPLE_FILES.pdf);

		const response = await actions.send(ana, 'POST', fillPath(API_PATHS.nodeCopy, { nodeId: folder.id }));
		const copied = nodeCopySchema.parse(response.json());

		if (copied.kind !== 'folder') {
			throw new Error('Expected a folder copy');
		}

		return copied.folder.id;
	}

	async function copiedFileOf(folderId: string): Promise<{ readonly status: string; readonly storageKey: string }> {
		const result = await testApp.database.pool.query<{ status: string; storage_key: string }>(
			`select status, storage_key from nodes where parent_id = $1 and kind = 'file'`,
			[folderId],
		);
		const row = result.rows[0];

		if (row === undefined) {
			throw new Error('Expected the copied file');
		}

		return { status: row.status, storageKey: row.storage_key };
	}

	async function reclaimEveryItem(): Promise<void> {
		await testApp.database.pool.query(`update copy_job_items set claimed_at = now() - make_interval(secs => $1)`, [COPY_RECLAIM_AFTER_SECONDS * 2]);
	}

	function repositories() {
		const database = createDatabase(testApp.database.pool);

		return { copies: createCopyRepository(database), uploads: createUploadRepository(database) };
	}

	// What a worker did before it died: the item claimed, the object copied and the file made ready,
	// nothing recorded. The claim is then old enough to be taken again.
	async function readyWithoutRecording(): Promise<ClaimedCopyItem> {
		const { copies, uploads } = repositories();
		const item = await copies.claimNextItem(COPY_RECLAIM_AFTER_SECONDS);

		if (item === null) {
			throw new Error('Expected a claim');
		}

		const readyInput = {
			ownerId: item.ownerId,
			uploadId: item.nodeId,
			contentType: item.contentType,
			maxVersions: MAX_FILE_VERSIONS,
			newFileEvent: null,
		};

		await testApp.storage.storage.copyPublished(item.sourceStorageKey, item.storageKey);
		await uploads.markReady(readyInput);
		await reclaimEveryItem();

		return item;
	}

	it('keeps the object of a file it made ready when recording the item fails once, and finishes it on the next claim', async () => {
		const folderId = await copyFolderWithAFile();
		const { copies, uploads } = repositories();
		let hasFailed = false;
		const flakyCopies = {
			claimNextItem: (...args: Parameters<typeof copies.claimNextItem>) => copies.claimNextItem(...args),
			async finishItem(...args: Parameters<typeof copies.finishItem>): Promise<void> {
				if (!hasFailed) {
					hasFailed = true;

					throw new Error(TRANSIENT_FAILURE);
				}

				await copies.finishItem(...args);
			},
		};
		const runCopyJobs = buildRunCopyJobs({ copies: flakyCopies, uploads, storage: testApp.storage.storage });

		await expect(runCopyJobs()).rejects.toThrow(TRANSIENT_FAILURE);

		const file = await copiedFileOf(folderId);

		expect(file.status).toBe('ready');
		expect(await testApp.storage.readPublished(file.storageKey)).not.toBeNull();

		await reclaimEveryItem();
		await runCopyJobs();

		expect(await testApp.storage.readPublished(file.storageKey)).not.toBeNull();
		expect((await runCopyJobs()).status).toBe('idle');
	});

	it('keeps the object of a file made ready by a worker that died before recording the item', async () => {
		const folderId = await copyFolderWithAFile();
		const { copies, uploads } = repositories();

		await readyWithoutRecording();
		await buildRunCopyJobs({ copies, uploads, storage: testApp.storage.storage })();

		const file = await copiedFileOf(folderId);

		expect(file.status).toBe('ready');
		expect(await testApp.storage.readPublished(file.storageKey)).not.toBeNull();
	});

	it('counts a file made ready by a worker that died before recording it as copied, not as failed', async () => {
		await copyFolderWithAFile();
		const { copies, uploads } = repositories();
		const item = await readyWithoutRecording();
		const run = await buildRunCopyJobs({ copies, uploads, storage: testApp.storage.storage })();
		const job = await testApp.database.pool.query<{ copied_files: number; failed_files: number }>(
			`select copied_files, failed_files from copy_jobs where id = $1`,
			[item.jobId],
		);

		expect(run.status).toBe('done');
		expect(job.rows[0]).toEqual({ copied_files: 1, failed_files: 0 });
	});
});
