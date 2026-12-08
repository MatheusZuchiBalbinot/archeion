import { DOMAIN_EVENT_TYPE, type UserId } from '@archeion/shared';

import type { FileStorage } from '../files/fileStorage';
import type { FailureLog } from '../shared/failureLog';
import type { Transact } from '../shared/transact';
import { deleteQueuedObjectsOf } from './deleteQueuedObjects';
import type { ObjectDeletionQueue } from './objectDeletionQueue';
import type { EmptiedTrash, TrashWithTrail } from './trashRepository';

export type EmptyTrashDependencies = {
	readonly transact: Transact<TrashWithTrail>;
	readonly deletionQueue: ObjectDeletionQueue;
	readonly storage: FileStorage;
	readonly failureLog: FailureLog;
};

export type EmptyTrashInput = {
	readonly ownerId: UserId;
	readonly requestId: string;
};

export type EmptyTrash = (input: EmptyTrashInput) => Promise<EmptiedTrash>;

/**
 * Deletes everything in the trash for good. The rows go first, in one transaction that also
 * queues their objects; the objects are deleted after the commit, and any that fail stay queued
 * for the next empty or the worker's daily clean-up (`purgeObjectDeletions`), so a storage hiccup
 * never leaves a row pointing at a deleted object.
 */
export function buildEmptyTrash(dependencies: EmptyTrashDependencies): EmptyTrash {
	const { transact } = dependencies;

	return async function emptyTrash(input: EmptyTrashInput): Promise<EmptiedTrash> {
		// An empty trash emptied again deletes no item and leaves no line in the trail.
		async function emptyWithTrail({ trash, auditLog, events }: TrashWithTrail): Promise<EmptiedTrash> {
			const removed = await trash.runExclusive(input.ownerId, (transaction) => transaction.emptyAll());

			if (removed.removedItems > 0) {
				await auditLog.record({ actorId: input.ownerId, action: 'trash_emptied', requestId: input.requestId });
				await events.publish({ type: DOMAIN_EVENT_TYPE.items_deleted, ownerId: input.ownerId, count: removed.removedItems });
			}

			return removed;
		}

		const emptied = await transact(input.ownerId, emptyWithTrail);

		// Even when nothing was removed now: the objects an earlier empty left queued go too.
		await deleteQueuedObjectsOf(dependencies, input.ownerId);

		return emptied;
	};
}
