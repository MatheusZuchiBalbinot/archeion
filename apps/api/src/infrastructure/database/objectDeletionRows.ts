import { and, isNotNull, sql, type SQL } from 'drizzle-orm';

import type { UserId } from '@archeion/shared';

import type { StorageKey } from '../../domain/nodes/storageKey';
import { ownedBy } from './access';
import type { Executor } from './database';
import { fileVersions, nodes, objectDeletions } from './schema';

/**
 * Queues the published objects of the owner's files `where` selects, for deletion after the commit.
 * One statement inside the database, so a drive of any size never passes the parameter limit. A
 * pending upload's key goes too: its bytes may already have been copied to objects/ by a completion
 * that lost the row (its folder went to the trash meanwhile), and nothing else would ever delete
 * them. Deleting a key that was never published is harmless. The owner is always part of the
 * filter, and a missing filter queues nothing.
 */
export async function queueStoredObjects(executor: Executor, ownerId: UserId, where: SQL | undefined): Promise<void> {
	const isStored = and(ownedBy(ownerId), where ?? sql`false`, isNotNull(nodes.storageKey));
	// Every column of the queue, in its order: an insert of a select names them all.
	const queuedColumns = { storageKey: nodes.storageKey, ownerId: nodes.ownerId, queuedAt: sql`now()`.as('queued_at') };
	const stored = executor.select(queuedColumns).from(nodes).where(isStored);

	await executor.insert(objectDeletions).select(stored).onConflictDoNothing();
}

/**
 * Queues one object unless a row still holds its key, in a single statement: a file, a pending
 * upload (in the trash or not) or a kept version. For an object published by a completion whose
 * upload is no longer there to take it.
 */
export async function queueUnheldObject(executor: Executor, ownerId: UserId, storageKey: StorageKey): Promise<void> {
	await executor.execute(sql`
		insert into ${objectDeletions} (storage_key, owner_id, queued_at)
		select ${storageKey}::uuid, ${ownerId}::uuid, now()
		where not exists (select 1 from ${nodes} where ${nodes.storageKey} = ${storageKey})
			and not exists (select 1 from ${fileVersions} where ${fileVersions.storageKey} = ${storageKey})
		on conflict do nothing
	`);
}
