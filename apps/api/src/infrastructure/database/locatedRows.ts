import { and, eq, inArray, isNotNull, sql, type SQL, type SQLWrapper } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import type { NodeSortKey } from '../../application/nodes/nodeRepository';
import type { LocatedEntry, TimeSortKey } from '../../application/shared/located';
import type { InstantText } from '../../application/shared/opaqueCursor';
import type { Database } from './database';
import { isActiveShareLink } from './drizzleShareLinkRepository';
import { nodeColumns } from './nodeRows';
import { toDriveNode, toNodeId, type NodeRow } from './rowMapping';
import { nodes, shareLinks } from './schema';

// What every list across folders reads of an item: the item, the folder it sits in, and when its
// last working share link ends.
export type LocatedRow = NodeRow & {
	readonly kindOrder: number;
	readonly nameKey: string;
	readonly locationName: string;
	readonly locationParentId: string | null;
	readonly sharedUntil: Date | null;
};

// The folder each node sits in. An inner join, so the root, which sits nowhere, never shows up.
export const location = alias(nodes, 'location');

export const isActiveLinkOfNode = and(eq(shareLinks.nodeId, nodes.id), isActiveShareLink);

export const locatedColumns = {
	...nodeColumns,
	kindOrder: nodes.kindOrder,
	nameKey: nodes.nameKey,
	locationName: location.name,
	locationParentId: location.parentId,
	sharedUntil: sql<Date | null>`(select max(${shareLinks.expiresAt}) from ${shareLinks} where ${isActiveLinkOfNode})`.mapWith(shareLinks.expiresAt),
};

// Every node but the root, which sits in no folder: left out before a page is cut, so the join with
// the folder afterwards never shortens it.
export const hasFolder = isNotNull(nodes.parentId);

// The rows of a page whose ids were cut from `nodes` alone. Joined before the cut, the folder is
// read for every match of the owner (thousands at the item limit), and the planner then reads the
// whole table to build the join.
export function isOnPage(pageIds: SQLWrapper): SQL {
	return inArray(nodes.id, pageIds);
}

// Nodes with their folder, for a query to narrow, sort and cut.
export function selectLocated(database: Database): ReturnType<typeof buildLocatedSelect> {
	return buildLocatedSelect(database);
}

// Keyset pagination, newest first: strictly older than the last row of the previous page.
export function comesBefore(instant: SQLWrapper, sortKey: TimeSortKey): SQL {
	return sql`(${instant}, ${nodes.id}) < (${sortKey.at}::timestamptz, ${sortKey.id}::uuid)`;
}

// A timestamp as text, as the database writes it, microseconds included, for a cursor to carry.
export function instantText(instant: SQLWrapper): SQL<InstantText> {
	return sql<InstantText>`(${instant})::text`;
}

export function comesAfterByName(sortKey: NodeSortKey): SQL {
	return sql`(${nodes.kindOrder}, ${nodes.nameKey}, ${nodes.id}) > (${sortKey.kindOrder}, ${sortKey.nameKey}, ${sortKey.id}::uuid)`;
}

// The storage page's lists are short and whole: no cursor to keep.
export function toUnsortedEntry(row: LocatedRow): LocatedEntry<null> {
	return toLocatedEntry(row, null);
}

export function toNameSortedEntry(row: LocatedRow): LocatedEntry<NodeSortKey> {
	return toLocatedEntry(row, { kindOrder: row.kindOrder, nameKey: row.nameKey, id: toNodeId(row.id) });
}

export function toLocatedEntry<TSortKey>(row: LocatedRow, sortKey: TSortKey): LocatedEntry<TSortKey> {
	const node = toDriveNode(row);
	const parentId = row.parentId === null ? null : toNodeId(row.parentId);

	if (parentId === null) {
		throw new Error(`Node ${row.id} was listed without a folder`);
	}

	return {
		node,
		location: { id: parentId, name: row.locationName, isRoot: row.locationParentId === null },
		sharedUntil: row.sharedUntil,
		sortKey,
	};
}

// Unannotated on purpose: its type is Drizzle's dynamic query builder, named through ReturnType above.
function buildLocatedSelect(database: Database) {
	return database.select(locatedColumns).from(nodes).innerJoin(location, eq(location.id, nodes.parentId)).$dynamic();
}
