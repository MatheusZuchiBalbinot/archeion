import type { UserId } from '@archeion/shared';

import type { StorageKey } from '../../domain/files/storageKey';
import type { AuditLog } from '../auth/ports';
import type { FileStorage } from '../files/fileStorage';
import { deleteQueuedBatch, MAX_KEYS_PER_DELETE } from './deleteQueuedObjects';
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
 * for the next empty or the next start of the API (`purgeObjectDeletions`), so a storage hiccup never leaves a row pointing at a deleted object.
 */
export function buildEmptyTrash(dependencies: EmptyTrashDependencies): EmptyTrash {
	const { trash, deletionQueue, storage, auditLog } = dependencies;

	return async function emptyTrash(input: EmptyTrashInput): Promise<EmptiedTrash> {
		const emptied = await trash.runExclusive(input.ownerId, (transaction) => transaction.emptyAll());

		await auditLog.record({ actorId: input.ownerId, action: 'trash_emptied', requestId: input.requestId });
		await deleteQueuedObjects(input.ownerId);

		return emptied;
	};

	async function deleteQueuedObjects(ownerId: UserId): Promise<void> {
		const queued = await deletionQueue.listForOwner(ownerId);

		for (let start = 0; start < queued.length; start += MAX_KEYS_PER_DELETE) {
			await deleteBatchQuietly(queued.slice(start, start + MAX_KEYS_PER_DELETE));
		}
	}

	async function deleteBatchQuietly(storageKeys: ReadonlyArray<StorageKey>): Promise<void> {
		try {
			await deleteQueuedBatch({ deletionQueue, storage }, storageKeys);
		} catch {
			// The keys stay in object_deletions and are tried again later. Nothing
			// reaches these objects any more: their rows are already gone.
		}
	}
}
