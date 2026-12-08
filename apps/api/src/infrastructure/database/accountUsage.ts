import { and, count, desc, eq, isNotNull, lt, sql } from 'drizzle-orm';

import type { UserId } from '@archeion/shared';

import type { AccountCounters, ContentTypeUsage, SpaceApart, UsageReader } from '../../application/account/getUsage';
import type { UsageReservations } from '../../application/account/usageReservations';
import { STORAGE_BUDGET_BYTES } from '../../constants/archeion';
import { ItemLimitReachedError, QuotaExceededError, StorageBudgetSpentError } from '../../domain/errors';
import { inTrash, isOutsideTrash, ownedBy } from './access';
import type { Executor } from './database';
import { utcToday } from './drizzleAiUsage';
import { aiUsage, fileVersions, nodes, users } from './schema';

export type Reservation = {
	readonly ownerId: UserId;
	readonly itemLimit: number;
	readonly quotaBytes: number;
	readonly sizeBytes: number;
};

export type Release = {
	readonly ownerId: UserId;
	readonly items: number;
	readonly reservedBytes: number;
};

// Any number the app uses for no other advisory lock.
const SERVICE_BYTES_LOCK_KEY = 7_302_118_604;

// Every account's bytes, pending ones included. Only a reservation adds to them (completing an
// upload moves its bytes from reserved to used), so reservations taking turns see each other's.
const SERVICE_BYTES = sql`(select coalesce(sum(${users.usedBytes} + ${users.reservedBytes}), 0) from ${users})`;

type ContentTypeRow = {
	readonly contentType: string | null;
	readonly bytes: number;
	readonly files: number;
};

/**
 * Holds the owner's row until the transaction ends: the lock every change to the drive shares. It is
 * always taken before any other row, so two flows never wait on each other in opposite orders.
 */
export async function lockOwner(executor: Executor, ownerId: UserId): Promise<void> {
	await executor.select({ id: users.id }).from(users).where(eq(users.id, ownerId)).for('update');
}

// Each check-and-count below is one UPDATE with the limit in its WHERE, so two requests at the
// last free slot or byte cannot both pass. Run inside the transaction that inserts the node: a
// failure later on (a name conflict) rolls the count back with it.

export async function takeItemSlot(executor: Executor, ownerId: UserId, itemLimit: number): Promise<void> {
	const hasFreeSlot = and(eq(users.id, ownerId), lt(users.itemCount, itemLimit));
	const [owner] = await executor
		.update(users)
		.set({ itemCount: sql`${users.itemCount} + 1` })
		.where(hasFreeSlot)
		.returning({ id: users.id });

	if (owner === undefined) {
		throw new ItemLimitReachedError(`The owner already has ${itemLimit} items`);
	}
}

/**
 * Takes one item slot and reserves the bytes of a new upload.
 */
export async function reserveUpload(executor: Executor, reservation: Reservation): Promise<void> {
	await reserveItems(executor, { ...reservation, items: 1 });
}

/**
 * Takes several item slots and reserves their bytes at once: a folder's copy, all or nothing.
 */
export async function reserveItems(executor: Executor, reservation: Reservation & { readonly items: number }): Promise<void> {
	const { ownerId, itemLimit, quotaBytes, sizeBytes, items } = reservation;

	await lockServiceBytes(executor);

	const fitsLimits = and(
		eq(users.id, ownerId),
		sql`${users.itemCount} + ${items} <= ${itemLimit}`,
		sql`${users.usedBytes} + ${users.reservedBytes} + ${sizeBytes} <= ${quotaBytes}`,
		sql`${SERVICE_BYTES} + ${sizeBytes} <= ${STORAGE_BUDGET_BYTES}`,
	);
	const [owner] = await executor
		.update(users)
		.set({ itemCount: sql`${users.itemCount} + ${items}`, reservedBytes: sql`${users.reservedBytes} + ${sizeBytes}` })
		.where(fitsLimits)
		.returning({ id: users.id });

	if (owner !== undefined) {
		return;
	}

	throw await refusalOf(executor, reservation);
}

export function createUsageReservations(executor: Executor): UsageReservations {
	return { reserve: (reservation) => reserveItems(executor, reservation) };
}

/**
 * Gives back the slots and reserved bytes of uploads that will not become files.
 */
export async function releaseUploads(executor: Executor, release: Release): Promise<void> {
	if (release.items === 0) {
		return;
	}

	const counters = { itemCount: sql`${users.itemCount} - ${release.items}`, reservedBytes: sql`${users.reservedBytes} - ${release.reservedBytes}` };

	await executor.update(users).set(counters).where(eq(users.id, release.ownerId));
}

/**
 * Reads the counters the limits are checked against, for showing them.
 */
export function createUsageReader(executor: Executor): UsageReader {
	return {
		async readCounters(ownerId: UserId): Promise<AccountCounters> {
			const [owner] = await executor
				.select({ itemCount: users.itemCount, usedBytes: sql<number>`${users.usedBytes} + ${users.reservedBytes}`.mapWith(Number) })
				.from(users)
				.where(eq(users.id, ownerId));

			// The session that called this belongs to the user, so the row is there.
			if (owner === undefined) {
				throw new Error('The signed-in user has no account row');
			}

			return owner;
		},

		async readContentTypes(ownerId: UserId): Promise<ReadonlyArray<ContentTypeUsage>> {
			const bytes = sql<number>`sum(${nodes.sizeBytes})`.mapWith(Number);
			const isOwnReadyFile = and(ownedBy(ownerId), eq(nodes.kind, 'file'), eq(nodes.status, 'ready'), isNotNull(nodes.contentType), isOutsideTrash);
			const rows = await executor
				.select({ contentType: nodes.contentType, bytes, files: count() })
				.from(nodes)
				.where(isOwnReadyFile)
				.groupBy(nodes.contentType)
				.orderBy(desc(bytes));

			return rows.map(toContentTypeUsage);
		},

		async readSpaceApart(ownerId: UserId): Promise<SpaceApart> {
			const isTrashedFile = and(ownedBy(ownerId), eq(nodes.kind, 'file'), eq(nodes.status, 'ready'), inTrash());
			const [trash] = await executor
				.select({ bytes: sql<number>`coalesce(sum(${nodes.sizeBytes}), 0)`.mapWith(Number), files: count() })
				.from(nodes)
				.where(isTrashedFile);
			const [versions] = await executor
				.select({ bytes: sql<number>`coalesce(sum(${fileVersions.sizeBytes}), 0)`.mapWith(Number) })
				.from(fileVersions)
				.where(ownedBy(ownerId, fileVersions.ownerId));

			return { trashBytes: trash?.bytes ?? 0, trashFiles: trash?.files ?? 0, versionBytes: versions?.bytes ?? 0 };
		},

		async readAiRequestsToday(ownerId: UserId): Promise<number> {
			const [today] = await executor
				.select({ requests: aiUsage.requests })
				.from(aiUsage)
				.where(and(ownedBy(ownerId, aiUsage.ownerId), eq(aiUsage.day, utcToday)));

			return today?.requests ?? 0;
		},
	};
}

// Refused: read the counters only to tell which limit it was.
async function refusalOf(executor: Executor, reservation: Reservation & { readonly items: number }): Promise<Error> {
	const { ownerId, itemLimit, quotaBytes, sizeBytes, items } = reservation;
	const ownerBytes = sql<number>`${users.usedBytes} + ${users.reservedBytes}`.mapWith(Number);
	const [current] = await executor.select({ itemCount: users.itemCount, bytes: ownerBytes }).from(users).where(eq(users.id, ownerId));

	if (current !== undefined && current.itemCount + items > itemLimit) {
		return new ItemLimitReachedError(`The owner would pass ${itemLimit} items`);
	}

	if (current !== undefined && current.bytes + sizeBytes > quotaBytes) {
		return new QuotaExceededError('The bytes do not fit in the quota');
	}

	return new StorageBudgetSpentError('The bytes do not fit in what the service may hold');
}

/**
 * Makes reservations take turns until the transaction ends, after the owner's row: two owners at
 * the service's last bytes cannot both pass the sum they each read. Freeing bytes needs no turn,
 * since it only leaves the sum smaller than a reservation read it.
 */
async function lockServiceBytes(executor: Executor): Promise<void> {
	await executor.execute(sql`select pg_advisory_xact_lock(${SERVICE_BYTES_LOCK_KEY})`);
}

function toContentTypeUsage(row: ContentTypeRow): ContentTypeUsage {
	// The query leaves out files without a type; one here means the query changed.
	if (row.contentType === null) {
		throw new Error('A ready file without a content type reached the storage page');
	}

	return { contentType: row.contentType, bytes: row.bytes, files: row.files };
}
