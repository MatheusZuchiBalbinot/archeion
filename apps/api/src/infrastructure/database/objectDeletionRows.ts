import { and, eq, isNotNull, sql, type SQL } from 'drizzle-orm';

import type { Executor } from './accountUsage';
import { nodes, objectDeletions } from './schema';

/**
 * Queues the objects of the published files `where` selects, for deletion after the commit. One
 * statement inside the database, so a drive of any size never passes the parameter limit. Only
 * published files have an object to delete; a pending upload's bytes expire under pending/.
 */
export async function queuePublishedObjects(executor: Executor, where: SQL | undefined): Promise<void> {
	const isPublished = and(where, eq(nodes.status, 'ready'), isNotNull(nodes.storageKey));
	// Every column of the queue, in its order: an insert of a select names them all.
	const queuedColumns = { storageKey: nodes.storageKey, ownerId: nodes.ownerId, queuedAt: sql`now()`.as('queued_at') };
	const published = executor.select(queuedColumns).from(nodes).where(isPublished);

	await executor.insert(objectDeletions).select(published).onConflictDoNothing();
}
