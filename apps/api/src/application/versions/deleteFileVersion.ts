import { NotFoundError } from '../../domain/errors';
import type { FileStorage } from '../files/fileStorage';
import type { FailureLog } from '../shared/failureLog';
import { deleteQueuedBatch } from '../trash/deleteQueuedObjects';
import type { ObjectDeletionQueue } from '../trash/objectDeletionQueue';
import type { FileVersionRepository, VersionTarget } from './fileVersionRepository';

export type DeleteFileVersionDependencies = {
	readonly versions: FileVersionRepository;
	readonly deletionQueue: ObjectDeletionQueue;
	readonly storage: FileStorage;
	readonly failureLog: FailureLog;
};

export type DeleteFileVersion = (target: VersionTarget) => Promise<void>;

/**
 * Deletes a version for good, as emptying the trash does: the row first, with its object queued,
 * then the object after the commit.
 */
export function buildDeleteFileVersion(dependencies: DeleteFileVersionDependencies): DeleteFileVersion {
	const { versions, deletionQueue, storage, failureLog } = dependencies;

	return async function deleteFileVersion(target: VersionTarget): Promise<void> {
		const storageKey = await versions.remove(target);

		if (storageKey === null) {
			throw new NotFoundError('Version not found');
		}

		try {
			await deleteQueuedBatch({ deletionQueue, storage, failureLog }, [storageKey]);
		} catch (error) {
			// The key stays in object_deletions for the next empty or the worker's daily clean-up;
			// nothing reaches the object any more.
			failureLog.warn({ err: error, fileId: target.fileId }, 'could not delete a version object; it stays queued');
		}
	};
}
