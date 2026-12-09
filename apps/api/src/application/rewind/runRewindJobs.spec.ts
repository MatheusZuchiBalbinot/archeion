import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { nodeIdSchema, userIdSchema, type RewindJobId, type UserId } from '@archeion/shared';

import { buildRepositories, type Repositories } from '../../composition/repositories';
import { QUEUE_RETRY } from '../../constants/archeion';
import { createDatabase } from '../../infrastructure/database/database';
import { createApiActions } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import type { RewindFolder } from './rewindFolder';
import type { ClaimedRewindJob, RewindJobRepository } from './rewindJobRepository';
import { MAX_REWIND_ATTEMPTS, REWIND_RECLAIM_AFTER_SECONDS } from './rewindPolicy';
import { buildRunRewindJobs, type RunRewindJobs } from './runRewindJobs';

const DATABASE_BLIP = 'connection terminated unexpectedly';
const NO_CHANGES = { versions: 0, restores: 0, removals: 0, skipped: 0 };

type JobRow = {
	readonly status: string;
	readonly attempts: number;
	readonly waitSeconds: number;
	readonly lastError: string | null;
};

describe('runRewindJobs', () => {
	let testApp: TestApp;
	let ownerId: UserId;
	let repositories: Repositories;
	let jobId: RewindJobId;
	let applied: number;
	let isFailing: boolean;

	beforeEach(async () => {
		testApp = await buildTestApp();

		const ana = await createApiActions(testApp).signInPerson('ana@example.com');

		ownerId = userIdSchema.parse(ana.id);
		repositories = buildRepositories(createDatabase(testApp.database.pool));
		applied = 0;
		isFailing = false;

		const created = await repositories.rewindJobs.create({
			ownerId,
			folderId: nodeIdSchema.parse(ana.rootFolderId),
			at: new Date(),
			itemIds: [],
			requestId: 'request-1',
		});

		if (created.status !== 'created') {
			throw new Error('Expected a new rewind job');
		}

		jobId = created.jobId;
	});

	afterEach(async () => {
		await testApp.close();
	});

	function build(): RunRewindJobs {
		const rewindFolder: Pick<RewindFolder, 'apply'> = {
			apply: () => {
				applied += 1;

				return isFailing ? Promise.reject(new Error(DATABASE_BLIP)) : Promise.resolve(NO_CHANGES);
			},
		};

		return buildRunRewindJobs({ jobs: repositories.rewindJobs, transact: repositories.transact, rewindFolder });
	}

	async function readJob(): Promise<JobRow> {
		const result = await testApp.database.pool.query<JobRow>(
			`select status, attempts, extract(epoch from available_at - now())::float8 as "waitSeconds", last_error as "lastError" from rewind_jobs`,
		);
		const [row] = result.rows;

		if (row === undefined) {
			throw new Error('Expected the rewind job');
		}

		return row;
	}

	async function eventTypes(): Promise<ReadonlyArray<string>> {
		const result = await testApp.database.pool.query<{ type: string }>(
			`select type from domain_events where type::text like 'rewind%' or type = 'folder_rewound'`,
		);

		return result.rows.map((row) => row.type);
	}

	async function makeDue(): Promise<void> {
		await testApp.database.pool.query('update rewind_jobs set available_at = now()');
	}

	// Two claims of the job: one that expired, then the one that took the job again since.
	async function claimTwice(): Promise<{ readonly expired: ClaimedRewindJob; readonly current: ClaimedRewindJob }> {
		const expired = await repositories.rewindJobs.claimNext(REWIND_RECLAIM_AFTER_SECONDS);

		await testApp.database.pool.query('update rewind_jobs set claimed_at = now() - make_interval(secs => $1)', [
			REWIND_RECLAIM_AFTER_SECONDS * 2,
		]);

		const current = await repositories.rewindJobs.claimNext(REWIND_RECLAIM_AFTER_SECONDS);

		if (expired === null || current === null) {
			throw new Error('Expected both claims');
		}

		return { expired, current };
	}

	// A runner that takes the given claim, as a worker holding it would.
	function runnerOf(claim: ClaimedRewindJob): RunRewindJobs {
		const rewindFolder: Pick<RewindFolder, 'apply'> = {
			apply: () => (isFailing ? Promise.reject(new Error(DATABASE_BLIP)) : Promise.resolve(NO_CHANGES)),
		};
		const jobs: RewindJobRepository = { ...repositories.rewindJobs, claimNext: () => Promise.resolve(claim) };

		return buildRunRewindJobs({ jobs, transact: repositories.transact, rewindFolder });
	}

	it('puts a failed rewind back to wait, and runs it again once the wait is over', async () => {
		const runRewindJobs = build();

		isFailing = true;

		expect(await runRewindJobs()).toMatchObject({ status: 'failed', jobId, isGivenUp: false });
		expect(await readJob()).toMatchObject({ status: 'pending', attempts: 1, lastError: `Error: ${DATABASE_BLIP}` });
		expect((await readJob()).waitSeconds).toBeCloseTo(QUEUE_RETRY.baseDelaySeconds, -1);
		expect(await runRewindJobs()).toEqual({ status: 'idle' });

		isFailing = false;
		await makeDue();

		expect(await runRewindJobs()).toEqual({ status: 'done', jobId });
		expect(await eventTypes()).toEqual(['folder_rewound']);
	});

	it('leaves a rewind to the worker that took it again when a claim that expired fails it', async () => {
		const { expired, current } = await claimTwice();

		isFailing = true;
		await runnerOf(expired)();

		expect(await readJob()).toMatchObject({ status: 'running', attempts: 2, lastError: null });

		isFailing = false;

		expect(await runnerOf(current)()).toEqual({ status: 'done', jobId });
		expect((await readJob()).status).toBe('done');
		expect(await eventTypes()).toEqual(['folder_rewound']);
	});

	it('tells the page once when a claim that expired finishes a rewind already done', async () => {
		const { expired, current } = await claimTwice();

		await runnerOf(current)();
		await runnerOf(expired)();

		expect((await readJob()).status).toBe('done');
		expect(await eventTypes()).toEqual(['folder_rewound']);
	});

	it('fails a rewind past its tries, and tells the page', async () => {
		const runRewindJobs = build();

		isFailing = true;

		for (const _attempt of Array.from({ length: MAX_REWIND_ATTEMPTS - 1 })) {
			await runRewindJobs();
			await makeDue();
		}

		expect(await runRewindJobs()).toMatchObject({ status: 'failed', isGivenUp: true });
		expect((await readJob()).status).toBe('failed');
		expect(await eventTypes()).toEqual(['rewind_failed']);
	});

	it('fails without running it a rewind that stopped its worker each time it was taken', async () => {
		const runRewindJobs = build();
		const abandoned = `update rewind_jobs set status = 'running', attempts = $1, claimed_at = now() - make_interval(secs => $2)`;

		await testApp.database.pool.query(abandoned, [MAX_REWIND_ATTEMPTS, REWIND_RECLAIM_AFTER_SECONDS * 2]);

		expect(await runRewindJobs()).toMatchObject({ status: 'failed', isGivenUp: true });
		expect(applied).toBe(0);
		expect((await readJob()).status).toBe('failed');
	});
});
