import { DOMAIN_EVENT_TYPE, type TrashBatchId, type UserId } from '@archeion/shared';

import { deleteQueuedObjectsOf } from './deleteQueuedObjects';
import type { EmptyTrashDependencies } from './emptyTrash';
import type { EmptiedTrash, TrashWithTrail } from './trashRepository';

export type DeleteFromTrashInput = {
	readonly ownerId: UserId;
	readonly batchIds: ReadonlyArray<TrashBatchId>;
	readonly requestId: string;
};

export type DeleteFromTrash = (input: DeleteFromTrashInput) => Promise<EmptiedTrash>;

/**
 * Deletes the chosen items of the trash for good, the same way as emptying it: the rows in one
 * transaction under the owner's lock, then their objects. Asking again for an item already gone
 * removes nothing and is no error.
 */
export function buildDeleteFromTrash(dependencies: EmptyTrashDependencies): DeleteFromTrash {
	const { transact } = dependencies;

	return async function deleteFromTrash(input: DeleteFromTrashInput): Promise<EmptiedTrash> {
		async function deleteWithTrail({ trash, auditLog, events }: TrashWithTrail): Promise<EmptiedTrash> {
			const removed = await trash.runExclusive(input.ownerId, (transaction) => transaction.emptyBatches(input.batchIds));

			if (removed.removedItems > 0) {
				await auditLog.record({ actorId: input.ownerId, action: 'trash_items_deleted', requestId: input.requestId });
				await events.publish({ type: DOMAIN_EVENT_TYPE.items_deleted, ownerId: input.ownerId, count: removed.removedItems });
			}

			return removed;
		}

		const deleted = await transact(input.ownerId, deleteWithTrail);

		if (deleted.removedItems === 0) {
			return deleted;
		}

		await deleteQueuedObjectsOf(dependencies, input.ownerId);

		return deleted;
	};
}
