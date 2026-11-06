import { inArray } from 'drizzle-orm';

import type { UserId } from '@archeion/shared';

import type { ObjectDeletionQueue } from '../../application/trash/objectDeletionQueue';
import { storageKeySchema, type StorageKey } from '../../domain/nodes/storageKey';
import { ownedBy } from './access';
import type { Database } from './database';
import { objectDeletions } from './schema';

export function createObjectDeletionQueue(database: Database): ObjectDeletionQueue {
	return { listForOwner, listAny, forget };

	async function listForOwner(ownerId: UserId, limit: number): Promise<ReadonlyArray<StorageKey>> {
		const rows = await database
			.select({ storageKey: objectDeletions.storageKey })
			.from(objectDeletions)
			.where(ownedBy(ownerId, objectDeletions.ownerId))
			.limit(limit);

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
