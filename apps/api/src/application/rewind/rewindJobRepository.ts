import type { NodeId, RewindJob, RewindJobId, UserId } from '@archeion/shared';

import type { RewindResult } from './rewindFolder';

export type NewRewindJob = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
	readonly at: Date;
	readonly itemIds: ReadonlyArray<NodeId>;
	readonly requestId: string;
};

// What asking for a job comes to: the job, or none while another of the owner's is still active.
export type RewindJobCreation = { readonly status: 'created'; readonly jobId: RewindJobId } | { readonly status: 'alreadyActive' };

// A job the worker took: it is `running` until it is finished, failed or put back to wait.
export type ClaimedRewindJob = NewRewindJob & {
	readonly id: RewindJobId;
	// The tries so far, this one counted.
	readonly attempts: number;
};

export interface RewindJobRepository {
	create(job: NewRewindJob): Promise<RewindJobCreation>;
	// Null when it is not the owner's.
	find(ownerId: UserId, jobId: RewindJobId): Promise<RewindJob | null>;
	// The oldest pending job whose wait is over, or a running one claimed longer ago than
	// `reclaimAfterSeconds` (its worker stopped), now running; one another worker holds is skipped.
	// Null when none waits.
	claimNext(reclaimAfterSeconds: number): Promise<ClaimedRewindJob | null>;
	// These leave a job that is no longer running as it is.
	finish(jobId: RewindJobId, result: RewindResult): Promise<void>;
	fail(jobId: RewindJobId): Promise<void>;
	// Pending again, to be taken once `delaySeconds` have passed.
	retryLater(jobId: RewindJobId, delaySeconds: number, error: string): Promise<void>;
}
