import { eq, inArray } from 'drizzle-orm';

import type { UserId } from '@archeion/shared';

import type { ObjectDeletionQueue } from '../../application/trash/objectDeletionQueue';
import { storageKeySchema, type StorageKey } from '../../domain/files/storageKey';
import type { Database } from './database';
import { objectDeletions } from './schema';

// Enough for the 10,000 items an account may hold.
const MAX_QUEUED_PER_OWNER = 10_000;

export function createObjectDeletionQueue(database: Database): ObjectDeletionQueue {
	return { listForOwner, listAny, forget };

	async function listForOwner(ownerId: UserId): Promise<ReadonlyArray<StorageKey>> {
		const rows = await database
			.select({ storageKey: objectDeletions.storageKey })
			.from(objectDeletions)
			.where(eq(objectDeletions.ownerId, ownerId))
			.limit(MAX_QUEUED_PER_OWNER);

		return rows.map(toStorageKey);
	}

	async function listAny(limit: number): Promise<ReadonlyArray<StorageKey>> {
		const rows = await database.select({ storageKey: objectDeletions.storageKey }).from(objectDeletions).limit(limit);

		return rows.map(toStorageKey);
	}

	async function forget(storageKeys: ReadonlyArray<StorageKey>): Promise<void> {
		if (storageKeys.length === 0) {
			return;
		}

		await database.delete(objectDeletions).where(inArray(objectDeletions.storageKey, [...storageKeys]));
	}
}

function toStorageKey(row: { readonly storageKey: string }): StorageKey {
	return storageKeySchema.parse(row.storageKey);
}
