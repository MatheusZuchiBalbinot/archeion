import type { UserId } from '@archeion/shared';

import { STALE_UPLOAD_GRACE_SECONDS } from './uploadPolicy';
import type { UploadRepository } from './uploadRepository';

export type ReleaseStaleUploadsDependencies = {
	readonly uploads: Pick<UploadRepository, 'listOwnersWithStaleUploads' | 'releaseStale'>;
};

export type StaleUploadsFailure = {
	readonly ownerId: UserId;
	readonly error: unknown;
};

export type StaleUploadsRelease = {
	readonly owners: number;
	// Owners whose release failed: the others went on, and these are tried again the next day.
	readonly failures: ReadonlyArray<StaleUploadsFailure>;
};

export type ReleaseStaleUploads = () => Promise<StaleUploadsRelease>;

/**
 * Gives back the slots and bytes that uploads abandoned long ago hold, owner by owner. Starting an
 * upload already frees the owner's on the way; this reaches the owners who never upload again.
 */
export function buildReleaseStaleUploads({ uploads }: ReleaseStaleUploadsDependencies): ReleaseStaleUploads {
	return async function releaseStaleUploads(): Promise<StaleUploadsRelease> {
		const owners = await uploads.listOwnersWithStaleUploads(STALE_UPLOAD_GRACE_SECONDS);
		const failures: StaleUploadsFailure[] = [];

		// One owner at a time, each under the owner's lock, and one that fails does not hold the rest.
		for (const ownerId of owners) {
			try {
				await uploads.releaseStale(ownerId, STALE_UPLOAD_GRACE_SECONDS);
			} catch (error) {
				failures.push({ ownerId, error });
			}
		}

		return { owners: owners.length, failures };
	};
}
