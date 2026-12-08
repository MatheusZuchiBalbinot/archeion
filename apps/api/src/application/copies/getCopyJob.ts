import type { CopyJob, CopyJobId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { CopyJobs } from './copyPorts';

export type GetCopyJobInput = {
	readonly ownerId: UserId;
	readonly jobId: CopyJobId;
};

export type GetCopyJob = (input: GetCopyJobInput) => Promise<CopyJob>;

// How far a folder's copy got, for the page that waits on it.
export function buildGetCopyJob(copyJobs: Pick<CopyJobs, 'find'>): GetCopyJob {
	return async function getCopyJob({ ownerId, jobId }: GetCopyJobInput): Promise<CopyJob> {
		const job = await copyJobs.find(ownerId, jobId);

		if (job === null) {
			throw new NotFoundError('Copy job not found');
		}

		return job;
	};
}
