import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import type { UserId } from '@archeion/shared';

import type { AccountEraser } from '../../application/account/deleteAccount';
import { ownedBy, ownedIn } from './access';
import { lockOwner } from './accountUsage';
import type { Database, Executor } from './database';
import { removeVersions } from './fileVersionRows';
import { queueStoredObjects } from './objectDeletionRows';
import {
	accountLinks,
	aiUsage,
	albumLinks,
	albumOpenings,
	assistantConversations,
	collections,
	copyJobs,
	domainEvents,
	fileContents,
	fileFields,
	fileVersions,
	folderLinks,
	nodeEvents,
	nodeNotes,
	rewindJobs,
	sessions,
	shareLinks,
	trashBatches,
	uploadLinks,
	uploadRules,
	users,
} from './schema';

// The row stays for the security trail, with nothing that names the person.
const ERASED_USER = {
	email: null,
	passwordHash: null,
	emailVerifiedAt: null,
	deletedAt: sql`now()`,
	itemCount: 0,
	usedBytes: 0,
	reservedBytes: 0,
	updatedAt: sql`now()`,
};

const countRowSchema = z.object({ removed: z.coerce.number() });

export function createAccountEraser(database: Database): AccountEraser {
	return { erase };

	function erase(ownerId: UserId): Promise<void> {
		return database.transaction(async (transaction) => {
			// The owner's row is the lock shared with moves and with every creation.
			await lockOwner(transaction, ownerId);
			await queueStoredObjects(transaction, ownerId, ownedBy(ownerId));
			await removeVersions(transaction, ownerId, ownedBy(ownerId, fileVersions.ownerId));

			// What points at the items first: every table here references them or the owner.
			await transaction.delete(nodeNotes).where(ownedBy(ownerId, nodeNotes.ownerId));
			await transaction.delete(assistantConversations).where(ownedBy(ownerId, assistantConversations.ownerId));
			await transaction.delete(albumOpenings).where(ownedBy(ownerId, albumOpenings.ownerId));
			await transaction.delete(albumLinks).where(ownedBy(ownerId, albumLinks.ownerId));
			await transaction.delete(collections).where(ownedBy(ownerId, collections.ownerId));
			await transaction.delete(shareLinks).where(ownedBy(ownerId, shareLinks.ownerId));
			await transaction.delete(uploadLinks).where(ownedBy(ownerId, uploadLinks.ownerId));
			await transaction.delete(folderLinks).where(ownedBy(ownerId, folderLinks.ownerId));
			await transaction.delete(uploadRules).where(ownedBy(ownerId, uploadRules.ownerId));
			await transaction.delete(trashBatches).where(ownedBy(ownerId, trashBatches.ownerId));
			await transaction.delete(fileFields).where(ownedBy(ownerId, fileFields.ownerId));
			await transaction.delete(fileContents).where(ownedBy(ownerId, fileContents.ownerId));
			await transaction.delete(nodeEvents).where(ownedBy(ownerId, nodeEvents.ownerId));
			// The account's events go with their deliveries, the addresses in them included.
			await transaction.delete(domainEvents).where(ownedBy(ownerId, domainEvents.ownerId));
			await transaction.delete(rewindJobs).where(ownedBy(ownerId, rewindJobs.ownerId));
			// Their items go with them.
			await transaction.delete(copyJobs).where(ownedBy(ownerId, copyJobs.ownerId));
			await transaction.delete(aiUsage).where(ownedBy(ownerId, aiUsage.ownerId));
			await transaction.delete(sessions).where(ownedBy(ownerId, sessions.userId));
			await transaction.delete(accountLinks).where(ownedBy(ownerId, accountLinks.userId));
			await deleteNodes(transaction, ownerId);
			await transaction.update(users).set(ERASED_USER).where(eq(users.id, ownerId));
		});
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
