import type { NodeId, RewindJobId, UserId } from '@archeion/shared';

import type { RewindFolder } from './rewindFolder';
import type { RewindJobRepository } from './rewindJobRepository';

export type RequestRewindDependencies = {
	readonly jobs: RewindJobRepository;
	readonly rewindFolder: Pick<RewindFolder, 'plan'>;
};

export type RequestRewindInput = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
	readonly at: Date;
	readonly itemIds: ReadonlyArray<NodeId>;
	readonly requestId: string;
};

export type RequestRewind = (input: RequestRewindInput) => Promise<RewindJobId>;

/**
 * Takes a confirmed rewind for the worker to run. The moment and the folder are checked now, as the
 * plan checks them, so a request that could never run is refused here and not left to fail later.
 */
export function buildRequestRewind({ jobs, rewindFolder }: RequestRewindDependencies): RequestRewind {
	return async function requestRewind(input: RequestRewindInput): Promise<RewindJobId> {
		await rewindFolder.plan({ ownerId: input.ownerId, folderId: input.folderId, at: input.at });

		return jobs.create(input);
	};
}
