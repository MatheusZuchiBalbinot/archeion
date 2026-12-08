import { and, asc, inArray, lte, sql } from 'drizzle-orm';

import type { UserId } from '@archeion/shared';

import type { ObjectDeletionQueue } from '../../application/trash/objectDeletionQueue';
import { QUEUE_RETRY } from '../../constants/archeion';
import { storageKeySchema, type StorageKey } from '../../domain/nodes/storageKey';
import { ownedBy } from './access';
import type { Database } from './database';
import { objectDeletions } from './schema';

export function createObjectDeletionQueue(database: Database): ObjectDeletionQueue {
	return { listForOwner, listAny, forget, postpone };

	async function listForOwner(ownerId: UserId, limit: number): Promise<ReadonlyArray<StorageKey>> {
		const rows = await database
			.select({ storageKey: objectDeletions.storageKey })
			.from(objectDeletions)
			.where(and(ownedBy(ownerId, objectDeletions.ownerId), isDue))
			.orderBy(asc(objectDeletions.availableAt))
			.limit(limit);

		return rows.map(toStorageKey);
	}

	async function listAny(limit: number): Promise<ReadonlyArray<StorageKey>> {
		const rows = await database
			.select({ storageKey: objectDeletions.storageKey })
			.from(objectDeletions)
			.where(isDue)
			.orderBy(asc(objectDeletions.availableAt))
			.limit(limit);

		return rows.map(toStorageKey);
	}

	async function forget(storageKeys: ReadonlyArray<StorageKey>): Promise<void> {
		if (storageKeys.length === 0) {
			return;
		}

		await database.delete(objectDeletions).where(inArray(objectDeletions.storageKey, [...storageKeys]));
	}

	async function postpone(storageKeys: ReadonlyArray<StorageKey>, error: string): Promise<void> {
		if (storageKeys.length === 0) {
			return;
		}

		// retryDelaySeconds worked out for each row, from its tries before this one.
		const delaySeconds = sql`least(${QUEUE_RETRY.baseDelaySeconds} * power(2, ${objectDeletions.attempts}), ${QUEUE_RETRY.maxDelaySeconds})`;
		const postponed = {
			attempts: sql`${objectDeletions.attempts} + 1`,
			availableAt: sql`now() + make_interval(secs => ${delaySeconds})`,
			lastError: error,
		};

		await database
			.update(objectDeletions)
			.set(postponed)
			.where(inArray(objectDeletions.storageKey, [...storageKeys]));
	}
}

const isDue = lte(objectDeletions.availableAt, sql`now()`);

function toStorageKey(row: { readonly storageKey: string }): StorageKey {
	return storageKeySchema.parse(row.storageKey);
}
