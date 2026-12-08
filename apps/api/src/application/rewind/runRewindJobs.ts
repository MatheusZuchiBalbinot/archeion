import { DOMAIN_EVENT_TYPE, type RewindJobId } from '@archeion/shared';

import { lastErrorOf } from '../../domain/queues/lastErrorOf';
import { retryDelaySeconds } from '../../domain/queues/retryDelay';
import type { EventPublisher } from '../shared/domainEvents';
import type { Transact } from '../shared/transact';
import type { RewindFolder, RewindResult } from './rewindFolder';
import type { ClaimedRewindJob, RewindJobRepository } from './rewindJobRepository';
import { MAX_REWIND_ATTEMPTS, REWIND_RECLAIM_AFTER_SECONDS } from './rewindPolicy';

// How a rewind ends, in one transaction: the job closed, and the event that tells the page.
export type RewindEnding = {
	readonly rewindJobs: RewindJobRepository;
	readonly events: EventPublisher;
};

export type RunRewindJobsDependencies = {
	readonly jobs: RewindJobRepository;
	readonly transact: Transact<RewindEnding>;
	readonly rewindFolder: Pick<RewindFolder, 'apply'>;
};

export type RewindJobRun =
	| { readonly status: 'idle' }
	| { readonly status: 'done'; readonly jobId: RewindJobId }
	| {
			readonly status: 'failed';
			readonly jobId: RewindJobId;
			readonly error: unknown;
			// Past its tries: the job failed for good, and the page heard of it.
			readonly isGivenUp: boolean;
	  };

// Runs the oldest waiting rewind, if any; the worker calls it in rounds.
export type RunRewindJobs = () => Promise<RewindJobRun>;

/**
 * Takes the oldest confirmed rewind and runs it. A failure past the steps a rewind skips on its own
 * (a name taken since, an item gone) puts it back to wait and tries it again, which is safe since
 * each step skips what is done; past its tries, the job fails, and what it did stays done, each step
 * being one the person can undo.
 */
export function buildRunRewindJobs({ jobs, transact, rewindFolder }: RunRewindJobsDependencies): RunRewindJobs {
	return async function runRewindJobs(): Promise<RewindJobRun> {
		const job = await jobs.claimNext(REWIND_RECLAIM_AFTER_SECONDS);

		if (job === null) {
			return { status: 'idle' };
		}

		// Its worker stopped each time it ran it: running it once more would stop this one too.
		if (job.attempts > MAX_REWIND_ATTEMPTS) {
			return giveUp(job, new Error(`Rewind ${job.id} stopped its worker ${String(MAX_REWIND_ATTEMPTS)} times`));
		}

		let result: RewindResult;

		try {
			result = await rewindFolder.apply(job);
		} catch (error) {
			return fail(job, error);
		}

		await transact(job.ownerId, (ending) => finishRewind(ending, job, result));

		return { status: 'done', jobId: job.id };
	};

	async function fail(job: ClaimedRewindJob, error: unknown): Promise<RewindJobRun> {
		if (job.attempts >= MAX_REWIND_ATTEMPTS) {
			return giveUp(job, error);
		}

		await jobs.retryLater(job, retryDelaySeconds(job.attempts), lastErrorOf(error));

		return { status: 'failed', jobId: job.id, error, isGivenUp: false };
	}

	async function giveUp(job: ClaimedRewindJob, error: unknown): Promise<RewindJobRun> {
		await transact(job.ownerId, (ending) => failRewind(ending, job));

		return { status: 'failed', jobId: job.id, error, isGivenUp: true };
	}
}

// A claim that expired, whose job another worker took since, tells the page nothing: that worker will.
async function finishRewind({ rewindJobs, events }: RewindEnding, job: ClaimedRewindJob, result: RewindResult): Promise<void> {
	const isEnded = await rewindJobs.finish(job, result);

	if (!isEnded) {
		return;
	}

	await events.publish({
		type: DOMAIN_EVENT_TYPE.folder_rewound,
		ownerId: job.ownerId,
		folderId: job.folderId,
		rewoundTo: job.at,
		rewindJobId: job.id,
	});
}

async function failRewind({ rewindJobs, events }: RewindEnding, job: ClaimedRewindJob): Promise<void> {
	const isEnded = await rewindJobs.fail(job);

	if (!isEnded) {
		return;
	}

	await events.publish({ type: DOMAIN_EVENT_TYPE.rewind_failed, ownerId: job.ownerId, folderId: job.folderId, rewindJobId: job.id });
}
