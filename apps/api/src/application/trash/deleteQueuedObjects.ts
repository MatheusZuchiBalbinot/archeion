import type { UserId } from '@archeion/shared';

import type { StorageKey } from '../../domain/nodes/storageKey';
import type { FileStorage } from '../files/fileStorage';
import type { ObjectDeletionQueue } from './objectDeletionQueue';

export type DeleteQueuedObjectsDependencies = {
	readonly deletionQueue: ObjectDeletionQueue;
	readonly storage: FileStorage;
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
 * Deletes every object queued for the owner, a batch at a time. A batch the storage fails on stays
 * queued for the next try (`purgeObjectDeletions`, in the worker's daily clean-up): nothing reaches these
 * objects any more, their rows are already gone.
 */
export async function deleteQueuedObjectsOf(dependencies: DeleteQueuedObjectsDependencies, ownerId: UserId): Promise<void> {
	const queued = await dependencies.deletionQueue.listForOwner(ownerId);

	for (let start = 0; start < queued.length; start += MAX_KEYS_PER_DELETE) {
		await deleteBatchQuietly(dependencies, queued.slice(start, start + MAX_KEYS_PER_DELETE));
	}
}

async function deleteBatchQuietly(dependencies: DeleteQueuedObjectsDependencies, storageKeys: ReadonlyArray<StorageKey>): Promise<void> {
	try {
		await deleteQueuedBatch(dependencies, storageKeys);
	} catch {
		// Left queued on purpose: see deleteQueuedObjectsOf.
	}
}
