import type { UserId } from '@archeion/shared';

import type { StorageKey } from '../../domain/nodes/storageKey';
import { lastErrorOf } from '../../domain/queues/lastErrorOf';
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

const KEPT_ERROR = 'The storage kept the object';

/**
 * Deletes one batch of queued objects, at most MAX_KEYS_PER_DELETE: the ones that are gone leave the
 * queue, and the ones the storage kept wait to be tried again. Returns how many were deleted; a storage
 * failure puts the whole batch back to wait and rejects.
 */
export async function deleteQueuedBatch(dependencies: DeleteQueuedObjectsDependencies, storageKeys: ReadonlyArray<StorageKey>): Promise<number> {
	const deleted = await deleteFromStorage(dependencies, storageKeys);
	const deletedKeys = new Set(deleted);
	const kept = storageKeys.filter((storageKey) => !deletedKeys.has(storageKey));

	await dependencies.deletionQueue.forget(deleted);
	await dependencies.deletionQueue.postpone(kept, KEPT_ERROR);

	return deleted.length;
}

/**
 * Deletes every object queued for the owner, a batch at a time, however many there are (versions
 * included). It stops when the storage fails: what is left waits for the worker's daily clean-up
 * (`purgeObjectDeletions`), and nothing reaches these objects any more, their rows are already gone.
 */
export async function deleteQueuedObjectsOf(dependencies: DeleteQueuedObjectsDependencies, ownerId: UserId): Promise<void> {
	let queued = await dependencies.deletionQueue.listForOwner(ownerId, MAX_KEYS_PER_DELETE);

	while (queued.length > 0) {
		const hasStorageAnswered = await deleteBatchQuietly(dependencies, queued);

		if (!hasStorageAnswered) {
			return;
		}

		queued = await dependencies.deletionQueue.listForOwner(ownerId, MAX_KEYS_PER_DELETE);
	}
}

async function deleteFromStorage(
	dependencies: DeleteQueuedObjectsDependencies,
	storageKeys: ReadonlyArray<StorageKey>,
): Promise<ReadonlyArray<StorageKey>> {
	try {
		return await dependencies.storage.deletePublished(storageKeys);
	} catch (error) {
		await dependencies.deletionQueue.postpone(storageKeys, lastErrorOf(error));

		throw error;
	}
}

async function deleteBatchQuietly(dependencies: DeleteQueuedObjectsDependencies, storageKeys: ReadonlyArray<StorageKey>): Promise<boolean> {
	try {
		await deleteQueuedBatch(dependencies, storageKeys);

		return true;
	} catch (error) {
		// Left queued on purpose: see deleteQueuedObjectsOf. Told, so a storage that keeps refusing shows.
		dependencies.failureLog.warn({ err: error, keys: storageKeys.length }, 'could not delete queued objects; they stay queued');

		return false;
	}
}
