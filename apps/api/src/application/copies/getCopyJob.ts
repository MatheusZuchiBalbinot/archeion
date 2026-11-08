import type { CopyJob, CopyJobId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { CopyRepository } from './copyRepository';

export type GetCopyJobInput = {
	readonly ownerId: UserId;
	readonly jobId: CopyJobId;
};

export type GetCopyJob = (input: GetCopyJobInput) => Promise<CopyJob>;

// How far a folder's copy got, for the page that waits on it.
export function buildGetCopyJob(copies: Pick<CopyRepository, 'findJob'>): GetCopyJob {
	return async function getCopyJob({ ownerId, jobId }: GetCopyJobInput): Promise<CopyJob> {
		const job = await copies.findJob(ownerId, jobId);

		if (job === null) {
			throw new NotFoundError('Copy job not found');
		}

		return job;
	};
}
