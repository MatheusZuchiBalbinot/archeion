import { DOMAIN_EVENT_TYPE, MS_PER_DAY, TRASH_RETENTION_DAYS, type UserId } from '@archeion/shared';

import type { EventPublisher } from '../shared/domainEvents';
import type { Transact } from '../shared/transact';
import type { EmptiedTrash, TrashRepository } from './trashRepository';

// What one owner's purge writes in its transaction: the items gone, and how many they were.
export type TrashPurge = {
	readonly trash: Pick<TrashRepository, 'runExclusive'>;
	readonly events: EventPublisher;
};

export type PurgeExpiredTrashDependencies = {
	readonly trash: Pick<TrashRepository, 'listOwnersWithBatchesBefore'>;
	readonly transact: Transact<TrashPurge>;
};

export type OwnerPurgeFailure = {
	readonly ownerId: UserId;
	readonly error: unknown;
};

export type ExpiredTrashPurge = {
	readonly owners: number;
	readonly removedItems: number;
	// Owners whose purge failed: the others went on, and these are tried again the next day.
	readonly failures: ReadonlyArray<OwnerPurgeFailure>;
};

export type PurgeExpiredTrash = (now: Date) => Promise<ExpiredTrashPurge>;

/**
 * Deletes for good what has been in the trash longer than the retention, owner by owner, each under
 * the owner's lock like an "Empty trash". The objects of what it deleted wait in the deletion queue,
 * which the daily clean-up empties right after.
 */
export function buildPurgeExpiredTrash({ trash, transact }: PurgeExpiredTrashDependencies): PurgeExpiredTrash {
	return async function purgeExpiredTrash(now: Date): Promise<ExpiredTrashPurge> {
		const cutoff = new Date(now.getTime() - TRASH_RETENTION_DAYS * MS_PER_DAY);
		const owners = await trash.listOwnersWithBatchesBefore(cutoff);
		const failures: OwnerPurgeFailure[] = [];
		let removedItems = 0;

		// One owner at a time, and one that fails does not keep the rest past their retention.
		for (const ownerId of owners) {
			try {
				const emptied = await transact(ownerId, (ports) => purgeOwner(ports, ownerId, cutoff));

				removedItems += emptied.removedItems;
			} catch (error) {
				failures.push({ ownerId, error });
			}
		}

		return { owners: owners.length, removedItems, failures };
	};
}

async function purgeOwner({ trash, events }: TrashPurge, ownerId: UserId, cutoff: Date): Promise<EmptiedTrash> {
	const emptied = await trash.runExclusive(ownerId, (transaction) => transaction.emptyBefore(cutoff));

	if (emptied.removedItems > 0) {
		await events.publish({ type: DOMAIN_EVENT_TYPE.items_deleted, ownerId, count: emptied.removedItems });
	}

	return emptied;
}
