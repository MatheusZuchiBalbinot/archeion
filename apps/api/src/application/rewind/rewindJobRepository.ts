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

// A job the worker took: it is `running` until it is finished or failed.
export type ClaimedRewindJob = NewRewindJob & {
	readonly id: RewindJobId;
};

export interface RewindJobRepository {
	create(job: NewRewindJob): Promise<RewindJobCreation>;
	// Null when it is not the owner's.
	find(ownerId: UserId, jobId: RewindJobId): Promise<RewindJob | null>;
	// The oldest pending job, now running; one another worker took is skipped. Null when none waits.
	claimNext(): Promise<ClaimedRewindJob | null>;
	finish(jobId: RewindJobId, result: RewindResult): Promise<void>;
	fail(jobId: RewindJobId): Promise<void>;
}
