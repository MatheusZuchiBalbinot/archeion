import { TRASH_RETENTION_DAYS } from '@archeion/shared';

import type { DeleteQueuedObjectsDependencies } from './deleteQueuedObjects';
import { buildPurgeObjectDeletions } from './purgeObjectDeletions';
import type { TrashRepository } from './trashRepository';

export type PurgeExpiredTrashDependencies = DeleteQueuedObjectsDependencies & {
	readonly trash: TrashRepository;
};

export type ExpiredTrashPurge = {
	readonly owners: number;
	readonly removedItems: number;
};

// Rejects only when the storage fails: the rows are gone by then, and their objects stay queued.
export type PurgeExpiredTrash = (now: Date) => Promise<ExpiredTrashPurge>;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Deletes for good what has been in the trash longer than the retention, owner by owner, each
 * under the owner's lock like an "Empty trash", then the objects of what it deleted.
 */
export function buildPurgeExpiredTrash(dependencies: PurgeExpiredTrashDependencies): PurgeExpiredTrash {
	const { trash } = dependencies;
	const purgeObjectDeletions = buildPurgeObjectDeletions(dependencies);

	return async function purgeExpiredTrash(now: Date): Promise<ExpiredTrashPurge> {
		const cutoff = new Date(now.getTime() - TRASH_RETENTION_DAYS * MS_PER_DAY);
		const owners = await trash.listOwnersWithBatchesBefore(cutoff);
		let removedItems = 0;

		for (const ownerId of owners) {
			const emptied = await trash.runExclusive(ownerId, (transaction) => transaction.emptyBefore(cutoff));

			removedItems += emptied.removedItems;
		}

		await purgeObjectDeletions();

		return { owners: owners.length, removedItems };
	};
}
