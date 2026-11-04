import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { z } from 'zod';

import type { UserId } from '@archeion/shared';

import type { AccountEraser } from '../../application/account/deleteAccount';
import { ownedBy, ownedIn } from './access';
import type { Executor } from './accountUsage';
import type { Database } from './database';
import { removeVersions } from './fileVersionRows';
import {
	aiUsage,
	albumLinks,
	collections,
	fileContents,
	fileFields,
	fileVersions,
	nodeEvents,
	nodeNotes,
	nodes,
	objectDeletions,
	sessions,
	shareLinks,
	trashBatches,
	uploadLinks,
	uploadRules,
	users,
} from './schema';

const countRowSchema = z.object({ removed: z.coerce.number() });

export function createAccountEraser(database: Database): AccountEraser {
	return { erase };

	function erase(ownerId: UserId): Promise<void> {
		return database.transaction(async (transaction) => {
			// The owner's row is the lock shared with moves and with every creation.
			await transaction.select({ id: users.id }).from(users).where(eq(users.id, ownerId)).for('update');
			await queuePublishedObjects(transaction, ownerId);
			await removeVersions(transaction, ownerId, eq(fileVersions.ownerId, ownerId));

			// What points at the items first: every table here references them or the owner.
			await transaction.delete(nodeNotes).where(eq(nodeNotes.ownerId, ownerId));
			await transaction.delete(albumLinks).where(eq(albumLinks.ownerId, ownerId));
			await transaction.delete(collections).where(eq(collections.ownerId, ownerId));
			await transaction.delete(shareLinks).where(eq(shareLinks.ownerId, ownerId));
			await transaction.delete(uploadLinks).where(eq(uploadLinks.ownerId, ownerId));
			await transaction.delete(uploadRules).where(eq(uploadRules.ownerId, ownerId));
			await transaction.delete(trashBatches).where(eq(trashBatches.ownerId, ownerId));
			await transaction.delete(fileFields).where(eq(fileFields.ownerId, ownerId));
			await transaction.delete(fileContents).where(eq(fileContents.ownerId, ownerId));
			await transaction.delete(nodeEvents).where(eq(nodeEvents.ownerId, ownerId));
			await transaction.delete(aiUsage).where(eq(aiUsage.ownerId, ownerId));
			await transaction.delete(sessions).where(eq(sessions.userId, ownerId));
			await deleteNodes(transaction, ownerId);
			await transaction
				.update(users)
				.set({
					oidcSubject: null,
					email: null,
					deletedAt: sql`now()`,
					itemCount: 0,
					usedBytes: 0,
					reservedBytes: 0,
					notificationsSeenAt: null,
					updatedAt: sql`now()`,
				})
				.where(eq(users.id, ownerId));
		});
	}
}

// Only published files have an object to delete; a pending upload's bytes expire under pending/.
async function queuePublishedObjects(executor: Executor, ownerId: UserId): Promise<void> {
	const published = await executor
		.select({ storageKey: nodes.storageKey })
		.from(nodes)
		.where(and(ownedBy(ownerId), eq(nodes.status, 'ready'), isNotNull(nodes.storageKey)));
	const queued = published.flatMap((row) => (row.storageKey === null ? [] : [{ storageKey: row.storageKey, ownerId }]));

	if (queued.length > 0) {
		await executor.insert(objectDeletions).values(queued).onConflictDoNothing();
	}
}

// parent_id is ON DELETE RESTRICT, checked row by row, so a folder can only go once its children
// are gone: leaves first, one level per round, the root last.
async function deleteNodes(executor: Executor, ownerId: UserId): Promise<void> {
	let removed: number;

	do {
		const result = await executor.execute(sql`
			with deleted as (
				delete from nodes node
				where ${ownedIn('node', ownerId)}
					and not exists (select 1 from nodes child where child.parent_id = node.id)
				returning 1
			)
			select count(*) as removed from deleted
		`);

		removed = countRowSchema.parse(result.rows[0]).removed;
	} while (removed > 0);
}
