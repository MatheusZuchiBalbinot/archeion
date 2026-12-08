import { deleteQueuedBatch, MAX_KEYS_PER_DELETE, type DeleteQueuedObjectsDependencies } from './deleteQueuedObjects';

// Resolves with how many objects were deleted; rejects when the storage fails.
export type PurgeObjectDeletions = () => Promise<number>;

/**
 * Deletes every queued object whose wait is over, whoever it belonged to. The worker runs it in its
 * daily clean-up, so objects left over by a failed empty don't wait for their owner to empty the trash
 * again. A key the storage keeps goes back to wait, so it never holds back the ones after it.
 */
export function buildPurgeObjectDeletions(dependencies: DeleteQueuedObjectsDependencies): PurgeObjectDeletions {
	const { deletionQueue } = dependencies;

	return async function purgeObjectDeletions(): Promise<number> {
		let deletedTotal = 0;
		let queued = await deletionQueue.listAny(MAX_KEYS_PER_DELETE);

		while (queued.length > 0) {
			deletedTotal += await deleteQueuedBatch(dependencies, queued);
			queued = await deletionQueue.listAny(MAX_KEYS_PER_DELETE);
		}

		return deletedTotal;
	};
}
