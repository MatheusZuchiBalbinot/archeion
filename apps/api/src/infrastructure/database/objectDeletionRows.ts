import { and, eq, isNotNull, sql, type SQL } from 'drizzle-orm';

import type { UserId } from '@archeion/shared';

import { ownedBy } from './access';
import type { Executor } from './database';
import { nodes, objectDeletions } from './schema';

/**
 * Queues the objects of the owner's published files `where` selects, for deletion after the commit.
 * One statement inside the database, so a drive of any size never passes the parameter limit. Only
 * published files have an object to delete; a pending upload's bytes expire under pending/. The
 * owner is always part of the filter, and a missing filter queues nothing.
 */
export async function queuePublishedObjects(executor: Executor, ownerId: UserId, where: SQL | undefined): Promise<void> {
	const isPublished = and(ownedBy(ownerId), where ?? sql`false`, eq(nodes.status, 'ready'), isNotNull(nodes.storageKey));
	// Every column of the queue, in its order: an insert of a select names them all.
	const queuedColumns = { storageKey: nodes.storageKey, ownerId: nodes.ownerId, queuedAt: sql`now()`.as('queued_at') };
	const published = executor.select(queuedColumns).from(nodes).where(isPublished);

	await executor.insert(objectDeletions).select(published).onConflictDoNothing();
}
