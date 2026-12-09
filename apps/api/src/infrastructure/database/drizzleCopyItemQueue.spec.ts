import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillPath, nodeCopySchema, type CopyJobId } from '@archeion/shared';

import { COPY_RECLAIM_AFTER_SECONDS } from '../../application/copies/copyPolicy';
import type { ClaimedCopyItem, CopyItemFinish, CopyItemOutcome } from '../../application/copies/copyPorts';
import { buildRepositories } from '../../composition/repositories';
import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import { SAMPLE_FILES } from '../../test/sampleFiles';
import { createDatabase } from './database';
import { createCopyItemQueue } from './drizzleCopyItemQueue';

type JobCounts = {
	readonly status: string;
	readonly copiedFiles: number;
	readonly failedFiles: number;
};

describe('the queue of a folder copy', () => {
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

	function copyItems(): ReturnType<typeof createCopyItemQueue> {
		return createCopyItemQueue(createDatabase(testApp.database.pool));
	}

	// As the worker finishes an item: inside the owner's transaction.
	function finish(item: ClaimedCopyItem, outcome: CopyItemOutcome): Promise<CopyItemFinish> {
		const { transact } = buildRepositories(createDatabase(testApp.database.pool));

		return transact(item.ownerId, (ports) => ports.copyItems.finish(item, outcome));
	}

	// A folder holding these files, copied: one job, one item for each file.
	async function copyFolderOf(name: string, fileNames: ReadonlyArray<string>): Promise<CopyJobId> {
		const folder = await actions.createFolder(ana, ana.rootFolderId, name);

		for (const fileName of fileNames) {
			await actions.uploadFile(ana, folder.id, fileName, SAMPLE_FILES.pdf);
		}

		const response = await actions.send(ana, 'POST', fillPath(API_PATHS.nodeCopy, { nodeId: folder.id }));
		const copied = nodeCopySchema.parse(response.json());

		if (copied.kind !== 'folder') {
			throw new Error('Expected a folder copy');
		}

		return copied.job.id;
	}

	async function claim(): Promise<ClaimedCopyItem> {
		const item = await copyItems().claimNext(COPY_RECLAIM_AFTER_SECONDS);

		if (item === null) {
			throw new Error('Expected an item to claim');
		}

		return item;
	}

	async function expireClaims(): Promise<void> {
		await testApp.database.pool.query(`update copy_job_items set claimed_at = now() - make_interval(secs => $1)`, [
			COPY_RECLAIM_AFTER_SECONDS * 2,
		]);
	}

	async function countsOf(jobId: CopyJobId): Promise<JobCounts> {
		const result = await testApp.database.pool.query<JobCounts>(
			`select status, copied_files as "copiedFiles", failed_files as "failedFiles" from copy_jobs where id = $1`,
			[jobId],
		);
		const [counts] = result.rows;

		if (counts === undefined) {
			throw new Error('Expected the copy job');
		}

		return counts;
	}

	it('counts an item once when a claim that expired finishes it after another worker took it again', async () => {
		const jobId = await copyFolderOf('Viagem', ['roteiro.pdf']);
		const expired = await claim();

		await expireClaims();

		const current = await claim();

		expect(await finish(expired, 'failed')).toBe('stale');
		expect(await countsOf(jobId)).toEqual({ status: 'copying', copiedFiles: 0, failedFiles: 0 });
		expect(await finish(current, 'copied')).toBe('done');
		expect(await countsOf(jobId)).toEqual({ status: 'done', copiedFiles: 1, failedFiles: 0 });
	});

	it('closes the job with its last item only', async () => {
		const jobId = await copyFolderOf('Viagem', ['mapa.pdf', 'roteiro.pdf']);
		const first = await claim();
		const second = await claim();

		expect(await finish(first, 'copied')).toBe('counted');
		expect(await countsOf(jobId)).toEqual({ status: 'copying', copiedFiles: 1, failedFiles: 0 });
		expect(await finish(second, 'failed')).toBe('done');
		expect(await countsOf(jobId)).toEqual({ status: 'done', copiedFiles: 1, failedFiles: 1 });
	});

	it('hands out the items of the oldest job first, each one once until its claim expires', async () => {
		const olderJobId = await copyFolderOf('Viagem', ['roteiro.pdf']);
		const newerJobId = await copyFolderOf('Casa', ['contas.pdf']);
		const first = await claim();
		const second = await claim();

		expect(first.jobId).toBe(olderJobId);
		expect(second.jobId).toBe(newerJobId);
		expect(await copyItems().claimNext(COPY_RECLAIM_AFTER_SECONDS)).toBeNull();

		await expireClaims();

		expect(await claim()).toMatchObject({ jobId: olderJobId, nodeId: first.nodeId, attempts: 2 });
	});
});
