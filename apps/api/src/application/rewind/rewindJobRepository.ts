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

// Which claim of a job the worker holds: only the latest may end it.
export type RewindClaim = Pick<ClaimedRewindJob, 'id' | 'attempts'>;

export interface RewindJobRepository {
	create(job: NewRewindJob): Promise<RewindJobCreation>;
	// Null when it is not the owner's.
	find(ownerId: UserId, jobId: RewindJobId): Promise<RewindJob | null>;
	// The oldest pending job whose wait is over, or a running one claimed longer ago than
	// `reclaimAfterSeconds` (its worker stopped), now running; one another worker holds is skipped.
	// Null when none waits.
	claimNext(reclaimAfterSeconds: number): Promise<ClaimedRewindJob | null>;
	// These change the job only while the claim is its latest and it is still running: false, and
	// nothing changed, when another claim took it since.
	finish(claim: RewindClaim, result: RewindResult): Promise<boolean>;
	fail(claim: RewindClaim): Promise<boolean>;
	// Pending again, to be taken once `delaySeconds` have passed.
	retryLater(claim: RewindClaim, delaySeconds: number, error: string): Promise<void>;
}
