import { and, desc, eq, inArray, notInArray, type SQL, type SQLWrapper } from 'drizzle-orm';

import type { NodeId, UserId } from '@archeion/shared';

import type { Executor } from './accountUsage';
import { fileVersions, objectDeletions } from './schema';

export type VersionTrim = {
	readonly ownerId: UserId;
	readonly fileId: NodeId;
	readonly keep: number;
};

/**
 * Drops the versions of a file past the newest `keep`, queueing their objects for deletion.
 * Returns the bytes they took, for the owner's counters.
 */
export async function dropVersionsBeyond(executor: Executor, trim: VersionTrim): Promise<number> {
	const kept = executor
		.select({ id: fileVersions.id })
		.from(fileVersions)
		.where(eq(fileVersions.fileId, trim.fileId))
		.orderBy(desc(fileVersions.id))
		.limit(trim.keep);

	return removeVersions(executor, trim.ownerId, and(eq(fileVersions.fileId, trim.fileId), notInArray(fileVersions.id, kept)));
}

/**
 * Drops every version of the files `fileIds` selects, before those files are deleted for good.
 * Returns the bytes they took.
 */
export function dropVersionsOf(executor: Executor, ownerId: UserId, fileIds: SQLWrapper): Promise<number> {
	return removeVersions(executor, ownerId, and(eq(fileVersions.ownerId, ownerId), inArray(fileVersions.fileId, fileIds)));
}

// Deletes the versions, queues their objects for deletion after the commit, and returns their bytes.
export async function removeVersions(executor: Executor, ownerId: UserId, where: SQL | undefined): Promise<number> {
	const removed = await executor
		.delete(fileVersions)
		.where(where)
		.returning({ storageKey: fileVersions.storageKey, sizeBytes: fileVersions.sizeBytes });

	if (removed.length === 0) {
		return 0;
	}

	const queued = removed.map((version) => ({ storageKey: version.storageKey, ownerId }));

	await executor.insert(objectDeletions).values(queued).onConflictDoNothing();

	return removed.reduce((total, version) => total + version.sizeBytes, 0);
}
