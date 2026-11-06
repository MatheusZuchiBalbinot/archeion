import type { RewindJob, RewindJobId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { RewindJobRepository } from './rewindJobRepository';

export type GetRewindJobInput = {
	readonly ownerId: UserId;
	readonly jobId: RewindJobId;
};

export type GetRewindJob = (input: GetRewindJobInput) => Promise<RewindJob>;

// Where a confirmed rewind stands; someone else's is a 404.
export function buildGetRewindJob(jobs: RewindJobRepository): GetRewindJob {
	return async function getRewindJob(input: GetRewindJobInput): Promise<RewindJob> {
		const job = await jobs.find(input.ownerId, input.jobId);

		if (job === null) {
			throw new NotFoundError('Rewind not found');
		}

		return job;
	};
}
