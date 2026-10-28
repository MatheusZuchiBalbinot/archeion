import type { StorageKey } from '../../domain/files/storageKey';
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
