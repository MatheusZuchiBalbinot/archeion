import { and, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import type { NodeEventKind } from '@archeion/shared';

import type {
	ActivityEntry,
	ActivityReads,
	ActivitySortKey,
	ActivityViewQuery,
} from '../../application/activity/activityReads';
import type { InstantText } from '../../application/shared/opaqueCursor';
import { ACTIVITY_SCOPE } from '../../constants/archeion';
import { assertUnreachable } from '../../lib/assertUnreachable';
import { isVisible, notTrashed, ownedBy } from './access';
import type { Database } from './database';
import { instantText, locatedColumns, location, toLocatedEntry, type LocatedRow } from './locatedRows';
import { toNodeId } from './rowMapping';
import { nodeEvents, nodes } from './schema';
import { subtreeIdsOf } from './subtree';

type ActivityRow = LocatedRow & {
	readonly eventId: string;
	readonly eventKind: NodeEventKind;
	readonly eventAt: Date;
	readonly eventAtText: InstantText;
	readonly eventName: string | null;
	readonly eventRewoundTo: Date | null;
	readonly destinationId: string | null;
	readonly destinationName: string | null;
	readonly destinationIsRoot: boolean;
};

// The folder an item was moved to, read with its current name, and left out once in the trash.
const destination = alias(nodes, 'destination');
const isDestination = and(eq(destination.id, nodeEvents.folderId), notTrashed(destination.deletedAt));
const activityColumns = {
	...locatedColumns,
	eventId: nodeEvents.id,
	eventKind: nodeEvents.kind,
	eventAt: nodeEvents.createdAt,
	eventAtText: instantText(nodeEvents.createdAt),
	eventName: nodeEvents.name,
	eventRewoundTo: nodeEvents.rewoundTo,
	destinationId: destination.id,
	destinationName: destination.name,
	destinationIsRoot: sql<boolean>`${destination.parentId} is null`,
};

export function createActivityReads(database: Database): ActivityReads {
	return { listActivity };

	async function listActivity(query: ActivityViewQuery): Promise<ReadonlyArray<ActivityEntry>> {
		const isAfterCursor = query.after === null ? undefined : eventComesBefore(query.after);
		const isOfKind = query.eventKinds === null ? undefined : inArray(nodeEvents.kind, [...query.eventKinds]);
		const isInScope = scopeFilterOf(query);
		const rows = await database
			.select(activityColumns)
			.from(nodeEvents)
			.innerJoin(nodes, eq(nodes.id, nodeEvents.nodeId))
			.innerJoin(location, eq(location.id, nodes.parentId))
			.leftJoin(destination, isDestination)
			.where(and(ownedBy(query.ownerId, nodeEvents.ownerId), isVisible, isAfterCursor, isOfKind, isInScope))
			.orderBy(desc(nodeEvents.createdAt), desc(nodeEvents.id))
			.limit(query.limit);

		return rows.map(toActivityEntry);
	}
}

function toActivityEntry(row: ActivityRow): ActivityEntry {
	const { destinationId, destinationName } = row;
	const folder =
		destinationId === null || destinationName === null
			? null
			: { id: toNodeId(destinationId), name: destinationName, isRoot: row.destinationIsRoot };
	const event = { kind: row.eventKind, at: row.eventAt, name: row.eventName, folder, rewoundTo: row.eventRewoundTo };

	return { ...toLocatedEntry(row, { at: row.eventAtText, eventId: row.eventId }), event };
}

function scopeFilterOf({ ownerId, scope }: ActivityViewQuery): SQL | undefined {
	switch (scope.kind) {
		case ACTIVITY_SCOPE.all:
			return undefined;
		case ACTIVITY_SCOPE.folder:
			return sql`${nodes.id} in (${subtreeIdsOf(ownerId, scope.folderId)})`;
		case ACTIVITY_SCOPE.item:
			return eq(nodes.id, scope.nodeId);
		default:
			return assertUnreachable(scope);
	}
}

function eventComesBefore(sortKey: ActivitySortKey): SQL {
	return sql`(${nodeEvents.createdAt}, ${nodeEvents.id}) < (${sortKey.at}::timestamptz, ${sortKey.eventId}::uuid)`;
}
