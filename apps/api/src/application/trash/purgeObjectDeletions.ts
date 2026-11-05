import { deleteQueuedBatch, MAX_KEYS_PER_DELETE, type DeleteQueuedObjectsDependencies } from './deleteQueuedObjects';

// Resolves with how many objects were deleted; rejects when the storage fails.
export type PurgeObjectDeletions = () => Promise<number>;

/**
 * Deletes every queued object, whoever it belonged to. The worker runs it in its daily clean-up,
 * so objects left over by a failed empty don't wait for their owner to empty the trash again.
 */
export function buildPurgeObjectDeletions(dependencies: DeleteQueuedObjectsDependencies): PurgeObjectDeletions {
	const { deletionQueue } = dependencies;

	return async function purgeObjectDeletions(): Promise<number> {
		let deletedTotal = 0;
		let queued = await deletionQueue.listAny(MAX_KEYS_PER_DELETE);

		while (queued.length > 0) {
			const deleted = await deleteQueuedBatch(dependencies, queued);

			// The storage kept every key of the batch: asking again now would only repeat the answer.
			if (deleted === 0) {
				break;
			}

			deletedTotal += deleted;
			queued = await deletionQueue.listAny(MAX_KEYS_PER_DELETE);
		}

		return deletedTotal;
	};
}
