import type { RewindJobId } from '@archeion/shared';

import type { EventPublisher } from '../shared/domainEvents';
import type { Transact } from '../shared/transact';
import type { RewindFolder, RewindResult } from './rewindFolder';
import type { ClaimedRewindJob, RewindJobRepository } from './rewindJobRepository';
import { REWIND_RECLAIM_AFTER_SECONDS } from './rewindPolicy';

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
	| { readonly status: 'failed'; readonly jobId: RewindJobId; readonly error: unknown };

// Runs the oldest waiting rewind, if any; the worker calls it in rounds.
export type RunRewindJobs = () => Promise<RewindJobRun>;

/**
 * Takes the oldest confirmed rewind and runs it. A failure past the steps a rewind skips on its own
 * (a name taken since, an item gone) marks the job failed: what it did stays done, each step being
 * one the person can undo.
 */
export function buildRunRewindJobs({ jobs, transact, rewindFolder }: RunRewindJobsDependencies): RunRewindJobs {
	return async function runRewindJobs(): Promise<RewindJobRun> {
		const job = await jobs.claimNext(REWIND_RECLAIM_AFTER_SECONDS);

		if (job === null) {
			return { status: 'idle' };
		}

		try {
			const result = await rewindFolder.apply(job);

			await transact(job.ownerId, (ending) => finishRewind(ending, job, result));

			return { status: 'done', jobId: job.id };
		} catch (error) {
			await transact(job.ownerId, (ending) => failRewind(ending, job));

			return { status: 'failed', jobId: job.id, error };
		}
	};
}

async function finishRewind({ rewindJobs, events }: RewindEnding, job: ClaimedRewindJob, result: RewindResult): Promise<void> {
	await rewindJobs.finish(job.id, result);
	await events.publish({ type: 'folder_rewound', ownerId: job.ownerId, folderId: job.folderId, rewoundTo: job.at, rewindJobId: job.id });
}

async function failRewind({ rewindJobs, events }: RewindEnding, job: ClaimedRewindJob): Promise<void> {
	await rewindJobs.fail(job.id);
	await events.publish({ type: 'rewind_failed', ownerId: job.ownerId, folderId: job.folderId, rewindJobId: job.id });
}
