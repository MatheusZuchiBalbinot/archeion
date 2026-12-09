import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillPath, MAX_FILE_VERSIONS, nodeCopySchema } from '@archeion/shared';

import { buildRepositories } from '../../composition/repositories';
import { createDatabase } from '../../infrastructure/database/database';
import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { SAMPLE_FILES } from '../../test/sampleFiles';
import type { Transact } from '../shared/transact';
import { COPY_RECLAIM_AFTER_SECONDS, MAX_COPY_ATTEMPTS } from './copyPolicy';
import type { ClaimedCopyItem } from './copyPorts';
import { buildRunCopyJobs, type CopyItemCount } from './runCopyJobs';

const TRANSIENT_FAILURE = 'connection terminated unexpectedly';
const RECORDING_CALL = 2;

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
		await testApp.database.pool.query(`update copy_job_items set claimed_at = now() - make_interval(secs => $1)`, [
			COPY_RECLAIM_AFTER_SECONDS * 2,
		]);
	}

	function repositories() {
		const { copyItems, uploads, transact } = buildRepositories(createDatabase(testApp.database.pool));

		return { copyItems, uploads, transact };
	}

	async function eventTypes(): Promise<ReadonlyArray<string>> {
		const result = await testApp.database.pool.query<{ type: string }>(
			`select type from domain_events where type::text like 'copy_%' order by occurred_at, id`,
		);

		return result.rows.map((row) => row.type);
	}

	// What a worker did before it died: the item claimed, the object copied and the file made ready,
	// nothing recorded. The claim is then old enough to be taken again.
	async function readyWithoutRecording(): Promise<ClaimedCopyItem> {
		const { copyItems, uploads } = repositories();
		const item = await copyItems.claimNext(COPY_RECLAIM_AFTER_SECONDS);

		if (item === null) {
			throw new Error('Expected a claim');
		}

		const readyInput = {
			ownerId: item.ownerId,
			uploadId: item.nodeId,
			contentType: item.contentType,
			maxVersions: MAX_FILE_VERSIONS,
		};

		await testApp.storage.storage.copyPublished(item.sourceStorageKey, item.storageKey);
		await uploads.markReady(readyInput);
		await reclaimEveryItem();

		return item;
	}

	it('keeps the object of a file it made ready when recording the item fails once, and finishes it on the next claim', async () => {
		const folderId = await copyFolderWithAFile();
		const { copyItems, transact } = repositories();
		let calls = 0;

		// The first transaction makes the file ready; the second, which records the item, fails once.
		const flakyTransact: Transact<CopyItemCount> = (ownerId, work) => {
			calls += 1;

			if (calls === RECORDING_CALL) {
				return Promise.reject(new Error(TRANSIENT_FAILURE));
			}

			return transact(ownerId, work);
		};

		const runCopyJobs = buildRunCopyJobs({ copyItems, storage: testApp.storage.storage, transact: flakyTransact });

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
		const { copyItems, transact } = repositories();

		await readyWithoutRecording();
		await buildRunCopyJobs({ copyItems, storage: testApp.storage.storage, transact })();

		const file = await copiedFileOf(folderId);

		expect(file.status).toBe('ready');
		expect(await testApp.storage.readPublished(file.storageKey)).not.toBeNull();
	});

	it('counts a file made ready by a worker that died before recording it as copied, not as failed', async () => {
		await copyFolderWithAFile();
		const { copyItems, transact } = repositories();
		const item = await readyWithoutRecording();
		const run = await buildRunCopyJobs({ copyItems, storage: testApp.storage.storage, transact })();
		const job = await testApp.database.pool.query<{ copied_files: number; failed_files: number }>(
			`select copied_files, failed_files from copy_jobs where id = $1`,
			[item.jobId],
		);

		expect(run.status).toBe('done');
		expect(job.rows[0]).toEqual({ copied_files: 1, failed_files: 0 });
	});

	it('leaves the file to the worker that took it again when a claim that expired gives up', async () => {
		const folderId = await copyFolderWithAFile();
		const { copyItems, transact } = repositories();
		const expired = await copyItems.claimNext(COPY_RECLAIM_AFTER_SECONDS);

		await reclaimEveryItem();

		const current = await copyItems.claimNext(COPY_RECLAIM_AFTER_SECONDS);
		const failingStorage = {
			...testApp.storage.storage,
			copyPublished: () => Promise.reject(new Error(TRANSIENT_FAILURE)),
		};
		const expiredClaim = { claimNext: () => Promise.resolve(expired) };
		const currentClaim = { claimNext: () => Promise.resolve(current) };
		const expiredRun = buildRunCopyJobs({ copyItems: expiredClaim, storage: failingStorage, transact });
		const currentRun = buildRunCopyJobs({ copyItems: currentClaim, storage: testApp.storage.storage, transact });

		expect((await expiredRun()).status).toBe('failed');
		expect((await copiedFileOf(folderId)).status).toBe('pending');
		expect(await eventTypes()).toEqual([]);
		expect((await currentRun()).status).toBe('done');
		expect((await copiedFileOf(folderId)).status).toBe('ready');
		expect(await eventTypes()).toEqual(['copy_finished']);
	});

	it('tells the owner’s pages of each file copied, and of the end of the copy with its last file', async () => {
		const folder = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');

		await actions.uploadFile(ana, folder.id, 'roteiro.pdf', SAMPLE_FILES.pdf);
		await actions.uploadFile(ana, folder.id, 'mapa.pdf', SAMPLE_FILES.pdf);
		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeCopy, { nodeId: folder.id }));

		const { copyItems, transact } = repositories();
		const runCopyJobs = buildRunCopyJobs({ copyItems, storage: testApp.storage.storage, transact });

		await runCopyJobs();
		await runCopyJobs();

		expect(await eventTypes()).toEqual(['copy_progressed', 'copy_finished']);
	});

	it('gives up without copying it a file whose claim was abandoned each time it was taken, and gives its space back', async () => {
		const folderId = await copyFolderWithAFile();
		const { copyItems, transact } = repositories();
		const { storageKey } = await copiedFileOf(folderId);

		await testApp.database.pool.query(`update copy_job_items set attempts = $1`, [MAX_COPY_ATTEMPTS]);
		await copyItems.claimNext(COPY_RECLAIM_AFTER_SECONDS);
		await reclaimEveryItem();

		const run = await buildRunCopyJobs({ copyItems, storage: testApp.storage.storage, transact })();
		const job = await testApp.database.pool.query<{ failed_files: number }>(`select failed_files from copy_jobs`);

		expect(run.status).toBe('failed');
		expect(job.rows).toEqual([{ failed_files: 1 }]);
		expect(await testApp.storage.readPublished(storageKey)).toBeNull();
		expect((await actions.readUsage(ana)).reservedBytes).toBe(0);
	});
});
