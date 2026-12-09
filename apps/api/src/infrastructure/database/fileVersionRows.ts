import { and, desc, eq, inArray, notInArray, sql, type SQL, type SQLWrapper } from 'drizzle-orm';
import { z } from 'zod';

import type { NodeId, UserId } from '@archeion/shared';

import { ownedBy } from './access';
import type { Executor } from './database';
import { fileVersions, objectDeletions } from './schema';

const removedBytesSchema = z.object({ bytes: z.coerce.number() });

export type VersionTrim = {
	readonly ownerId: UserId;
	readonly fileId: NodeId;
	readonly keep: number;
};

/** Queues the dropped versions' objects for deletion and returns the bytes they took, for the owner's counters. */
export async function dropVersionsBeyond(executor: Executor, trim: VersionTrim): Promise<number> {
	const kept = executor
		.select({ id: fileVersions.id })
		.from(fileVersions)
		.where(eq(fileVersions.fileId, trim.fileId))
		.orderBy(desc(fileVersions.id))
		.limit(trim.keep);

	return removeVersions(
		executor,
		trim.ownerId,
		and(eq(fileVersions.fileId, trim.fileId), notInArray(fileVersions.id, kept)),
	);
}

export function dropVersionsOf(executor: Executor, ownerId: UserId, fileIds: SQLWrapper): Promise<number> {
	return removeVersions(
		executor,
		ownerId,
		and(ownedBy(ownerId, fileVersions.ownerId), inArray(fileVersions.fileId, fileIds)),
	);
}

// One statement, so an owner with many versions never passes the parameter limit of a statement. The owner is always
// part of the filter, and a missing filter removes nothing.
export async function removeVersions(executor: Executor, ownerId: UserId, where: SQL | undefined): Promise<number> {
	const isOwnSelected = and(ownedBy(ownerId, fileVersions.ownerId), where ?? sql`false`);
	const result = await executor.execute(sql`
		with removed as (
			delete from ${fileVersions} where ${isOwnSelected} returning storage_key, size_bytes
		), queued as (
			insert into ${objectDeletions} (storage_key, owner_id) select storage_key, ${ownerId}::uuid from removed on conflict do nothing
		)
		select coalesce(sum(size_bytes), 0) as bytes from removed
	`);

	return removedBytesSchema.parse(result.rows[0]).bytes;
}
