import { and, count, desc, eq, isNotNull, lt, sql } from 'drizzle-orm';

import type { UserId } from '@archeion/shared';

import type { AccountCounters, ContentTypeUsage, UsageReader } from '../../application/account/getUsage';
import { ItemLimitReachedError, QuotaExceededError } from '../../domain/errors';
import { ownedBy } from './access';
import type { Executor } from './database';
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
	const { ownerId, itemLimit, quotaBytes, sizeBytes } = reservation;
	const fitsLimits = and(
		eq(users.id, ownerId),
		lt(users.itemCount, itemLimit),
		sql`${users.usedBytes} + ${users.reservedBytes} + ${sizeBytes} <= ${quotaBytes}`,
	);
	const [owner] = await executor
		.update(users)
		.set({ itemCount: sql`${users.itemCount} + 1`, reservedBytes: sql`${users.reservedBytes} + ${sizeBytes}` })
		.where(fitsLimits)
		.returning({ id: users.id });

	if (owner !== undefined) {
		return;
	}

	// Refused: read the counters only to tell which limit it was.
	const [current] = await executor.select({ itemCount: users.itemCount }).from(users).where(eq(users.id, ownerId));

	if (current !== undefined && current.itemCount >= itemLimit) {
		throw new ItemLimitReachedError(`The owner already has ${itemLimit} items`);
	}

	throw new QuotaExceededError('The upload does not fit in the quota');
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
			const isOwnReadyFile = and(ownedBy(ownerId), eq(nodes.kind, 'file'), eq(nodes.status, 'ready'), isNotNull(nodes.contentType));
			const rows = await executor
				.select({ contentType: nodes.contentType, bytes, files: count() })
				.from(nodes)
				.where(isOwnReadyFile)
				.groupBy(nodes.contentType)
				.orderBy(desc(bytes));
			const versionBytes = sql<number>`sum(${fileVersions.sizeBytes})`.mapWith(Number);
			const versionRows = await executor
				.select({ contentType: fileVersions.contentType, bytes: versionBytes })
				.from(fileVersions)
				.where(ownedBy(ownerId, fileVersions.ownerId))
				.groupBy(fileVersions.contentType);

			// Versions take space, so they count under their type, even a type no current file has; they
			// are not files of their own.
			return withVersionBytes(rows.map(toContentTypeUsage), versionRows);
		},

		// The day is the database's, as when the request was counted.
		async readAiRequestsToday(ownerId: UserId): Promise<number> {
			const [today] = await executor
				.select({ requests: aiUsage.requests })
				.from(aiUsage)
				.where(and(ownedBy(ownerId, aiUsage.ownerId), eq(aiUsage.day, sql`current_date`)));

			return today?.requests ?? 0;
		},
	};
}

function toContentTypeUsage(row: ContentTypeRow): ContentTypeUsage {
	// The query leaves out files without a type; one here means the query changed.
	if (row.contentType === null) {
		throw new Error('A ready file without a content type reached the storage page');
	}

	return { contentType: row.contentType, bytes: row.bytes, files: row.files };
}

// Largest share first, as the files alone came.
function withVersionBytes(
	files: ReadonlyArray<ContentTypeUsage>,
	versions: ReadonlyArray<{ readonly contentType: string; readonly bytes: number }>,
): ReadonlyArray<ContentTypeUsage> {
	const byType = new Map(files.map((usage) => [usage.contentType, usage]));

	for (const version of versions) {
		const current = byType.get(version.contentType);
		const files = current?.files ?? 0;
		const bytes = (current?.bytes ?? 0) + version.bytes;

		byType.set(version.contentType, { contentType: version.contentType, bytes, files });
	}

	return [...byType.values()].toSorted((left, right) => right.bytes - left.bytes);
}
