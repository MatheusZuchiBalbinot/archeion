import type { RewindJobId } from '@archeion/shared';

import type { RewindFolder } from './rewindFolder';
import type { RewindJobRepository } from './rewindJobRepository';
import { REWIND_RECLAIM_AFTER_SECONDS } from './rewindPolicy';

export type RunRewindJobsDependencies = {
	readonly jobs: RewindJobRepository;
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
export function buildRunRewindJobs({ jobs, rewindFolder }: RunRewindJobsDependencies): RunRewindJobs {
	return async function runRewindJobs(): Promise<RewindJobRun> {
		const job = await jobs.claimNext(REWIND_RECLAIM_AFTER_SECONDS);

		if (job === null) {
			return { status: 'idle' };
		}

		try {
			const result = await rewindFolder.apply(job);

			await jobs.finish(job.id, result);

			return { status: 'done', jobId: job.id };
		} catch (error) {
			await jobs.fail(job.id);

			return { status: 'failed', jobId: job.id, error };
		}
	};
}
