import { ne, or, sql } from 'drizzle-orm';

import type { UsageAudit, UsageDrift } from '../../application/operations/usageAudit';
import { belongsToUser } from './access';
import type { Database } from './database';
import { toUserId } from './rowMapping';
import { fileVersions, nodes, users } from './schema';

type DriftRow = {
	readonly ownerId: string;
	readonly countedItems: number;
	readonly actualItems: number;
	readonly countedUsedBytes: number;
	readonly actualUsedBytes: number;
	readonly countedReservedBytes: number;
	readonly actualReservedBytes: number;
};

/**
 * The counters as the writes keep them: the root folder takes no slot, every other item does
 * (pending and trashed ones too); used bytes are the checked files, trashed ones included, and the
 * kept versions; reserved bytes are the uploads still on their way. One read of the whole table, once
 * a day: it is bounded by the item cap of each account.
 */
export function createUsageAudit(database: Database): UsageAudit {
	return { findDrift };

	async function findDrift(): Promise<ReadonlyArray<UsageDrift>> {
		const nodeTotals = database
			.select({
				ownerId: nodes.ownerId,
				items: sql<number>`count(*) filter (where ${nodes.parentId} is not null)`.as('items'),
				readyBytes: sql<number>`coalesce(sum(${nodes.sizeBytes}) filter (where ${nodes.status} = 'ready'), 0)`.as(
					'ready_bytes',
				),
				pendingBytes: sql<number>`coalesce(sum(${nodes.sizeBytes}) filter (where ${nodes.status} = 'pending'), 0)`.as(
					'pending_bytes',
				),
			})
			.from(nodes)
			.groupBy(nodes.ownerId)
			.as('node_totals');
		const versionTotals = database
			.select({ ownerId: fileVersions.ownerId, bytes: sql<number>`sum(${fileVersions.sizeBytes})`.as('version_bytes') })
			.from(fileVersions)
			.groupBy(fileVersions.ownerId)
			.as('version_totals');
		const actualItems = sql<number>`coalesce(${nodeTotals.items}, 0)::bigint`.mapWith(Number);
		const actualUsedBytes =
			sql<number>`(coalesce(${nodeTotals.readyBytes}, 0) + coalesce(${versionTotals.bytes}, 0))::bigint`.mapWith(
				Number,
			);
		const actualReservedBytes = sql<number>`coalesce(${nodeTotals.pendingBytes}, 0)::bigint`.mapWith(Number);
		const isDrifted = or(
			ne(users.itemCount, actualItems),
			ne(users.usedBytes, actualUsedBytes),
			ne(users.reservedBytes, actualReservedBytes),
		);
		const rows = await database
			.select({
				ownerId: users.id,
				countedItems: users.itemCount,
				actualItems,
				countedUsedBytes: users.usedBytes,
				actualUsedBytes,
				countedReservedBytes: users.reservedBytes,
				actualReservedBytes,
			})
			.from(users)
			.leftJoin(nodeTotals, belongsToUser(nodeTotals.ownerId))
			.leftJoin(versionTotals, belongsToUser(versionTotals.ownerId))
			.where(isDrifted);

		return rows.map(toUsageDrift);
	}
}

function toUsageDrift(row: DriftRow): UsageDrift {
	return {
		ownerId: toUserId(row.ownerId),
		items: { counted: row.countedItems, actual: row.actualItems },
		usedBytes: { counted: row.countedUsedBytes, actual: row.actualUsedBytes },
		reservedBytes: { counted: row.countedReservedBytes, actual: row.actualReservedBytes },
	};
}
