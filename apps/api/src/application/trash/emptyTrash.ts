import type { UserId } from '@archeion/shared';

import type { AuditLog } from '../auth/ports';
import type { FileStorage } from '../files/fileStorage';
import { deleteQueuedObjectsOf } from './deleteQueuedObjects';
import type { ObjectDeletionQueue } from './objectDeletionQueue';
import type { EmptiedTrash, TrashRepository } from './trashRepository';

export type EmptyTrashDependencies = {
	readonly trash: TrashRepository;
	readonly deletionQueue: ObjectDeletionQueue;
	readonly storage: FileStorage;
	readonly auditLog: AuditLog;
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
	const { trash, auditLog } = dependencies;

	return async function emptyTrash(input: EmptyTrashInput): Promise<EmptiedTrash> {
		const emptied = await trash.runExclusive(input.ownerId, (transaction) => transaction.emptyAll());

		await auditLog.record({ actorId: input.ownerId, action: 'trash_emptied', requestId: input.requestId });
		await deleteQueuedObjectsOf(dependencies, input.ownerId);

		return emptied;
	};
}
