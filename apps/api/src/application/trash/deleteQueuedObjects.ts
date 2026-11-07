import type { UserId } from '@archeion/shared';

import type { StorageKey } from '../../domain/nodes/storageKey';
import type { FileStorage } from '../files/fileStorage';
import type { FailureLog } from '../shared/failureLog';
import type { ObjectDeletionQueue } from './objectDeletionQueue';

export type DeleteQueuedObjectsDependencies = {
	readonly deletionQueue: ObjectDeletionQueue;
	readonly storage: FileStorage;
	readonly failureLog: FailureLog;
};

// The most keys one DeleteObjects call takes.
export const MAX_KEYS_PER_DELETE = 1000;

/**
 * Deletes one batch of queued objects, at most MAX_KEYS_PER_DELETE, and takes the ones that are
 * gone off the queue. Returns how many those were; a storage failure rejects and leaves them all queued.
 */
export async function deleteQueuedBatch(dependencies: DeleteQueuedObjectsDependencies, storageKeys: ReadonlyArray<StorageKey>): Promise<number> {
	const deleted = await dependencies.storage.deletePublished(storageKeys);

	await dependencies.deletionQueue.forget(deleted);

	return deleted.length;
}

/**
 * Deletes every object queued for the owner, a batch at a time, however many there are (versions
 * included). It stops at the first batch the storage keeps whole: that batch stays queued for the next
 * try (`purgeObjectDeletions`, in the worker's daily clean-up), and nothing reaches these objects any
 * more, their rows are already gone.
 */
export async function deleteQueuedObjectsOf(dependencies: DeleteQueuedObjectsDependencies, ownerId: UserId): Promise<void> {
	let queued = await dependencies.deletionQueue.listForOwner(ownerId, MAX_KEYS_PER_DELETE);

	while (queued.length > 0) {
		const deleted = await deleteBatchQuietly(dependencies, queued);

		if (deleted === 0) {
			return;
		}

		queued = await dependencies.deletionQueue.listForOwner(ownerId, MAX_KEYS_PER_DELETE);
	}
}

async function deleteBatchQuietly(dependencies: DeleteQueuedObjectsDependencies, storageKeys: ReadonlyArray<StorageKey>): Promise<number> {
	try {
		return await deleteQueuedBatch(dependencies, storageKeys);
	} catch (error) {
		// Left queued on purpose: see deleteQueuedObjectsOf. Told, so a storage that keeps refusing shows.
		dependencies.failureLog.warn({ err: error, keys: storageKeys.length }, 'could not delete queued objects; they stay queued');

		return 0;
	}
}
