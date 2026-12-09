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
 * The keys the storage kept wait to be tried again. A storage failure puts the whole batch back to wait and rejects.
 */
export async function deleteQueuedBatch(
	dependencies: DeleteQueuedObjectsDependencies,
	storageKeys: ReadonlyArray<StorageKey>,
): Promise<number> {
	const deleted = await deleteFromStorage(dependencies, storageKeys);
	const deletedKeys = new Set(deleted);
	const kept = storageKeys.filter((storageKey) => !deletedKeys.has(storageKey));

	await dependencies.deletionQueue.forget(deleted);
	await dependencies.deletionQueue.postpone(kept, KEPT_ERROR);

	return deleted.length;
}

/**
 * However many there are. It stops when the storage fails: the rest waits for the daily clean-up
 * (`purgeObjectDeletions`), and their rows are already gone, so nothing reaches them.
 */
export async function deleteQueuedObjectsOf(
	dependencies: DeleteQueuedObjectsDependencies,
	ownerId: UserId,
): Promise<void> {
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

async function deleteBatchQuietly(
	dependencies: DeleteQueuedObjectsDependencies,
	storageKeys: ReadonlyArray<StorageKey>,
): Promise<boolean> {
	try {
		await deleteQueuedBatch(dependencies, storageKeys);

		return true;
	} catch (error) {
		// Left queued on purpose: see deleteQueuedObjectsOf. Told, so a storage that keeps refusing shows.
		dependencies.failureLog.warn(
			{ err: error, keys: storageKeys.length },
			'could not delete queued objects; they stay queued',
		);

		return false;
	}
}
