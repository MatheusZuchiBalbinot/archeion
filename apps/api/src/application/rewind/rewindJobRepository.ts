import type { NodeId, RewindJob, RewindJobId, UserId } from '@archeion/shared';

import type { RewindResult } from './rewindFolder';

export type NewRewindJob = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
	readonly at: Date;
	readonly itemIds: ReadonlyArray<NodeId>;
	readonly requestId: string;
};

export type RewindJobCreation =
	{ readonly status: 'created'; readonly jobId: RewindJobId } | { readonly status: 'alreadyActive' };

// `running` until it is finished, failed or put back to wait.
export type ClaimedRewindJob = NewRewindJob & {
	readonly id: RewindJobId;
	// The tries so far, this one counted.
	readonly attempts: number;
};

// Only the latest claim may end the job.
export type RewindClaim = Pick<ClaimedRewindJob, 'id' | 'attempts'>;

export interface RewindJobRepository {
	create(job: NewRewindJob): Promise<RewindJobCreation>;
	// Null when it is not the owner's.
	find(ownerId: UserId, jobId: RewindJobId): Promise<RewindJob | null>;
	// Or a running one claimed longer ago than `reclaimAfterSeconds` (its worker stopped); one another worker holds is
	// skipped.
	claimNext(reclaimAfterSeconds: number): Promise<ClaimedRewindJob | null>;
	// Only while the claim is the latest and the job still runs: false, and nothing changed, otherwise.
	finish(claim: RewindClaim, result: RewindResult): Promise<boolean>;
	fail(claim: RewindClaim): Promise<boolean>;
	// Pending again, to be taken once `delaySeconds` have passed.
	retryLater(claim: RewindClaim, delaySeconds: number, error: string): Promise<void>;
}
