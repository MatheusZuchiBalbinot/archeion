import { and, asc, desc, eq, exists, gte, inArray, isNotNull, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { IMAGE_TYPE_PREFIX, mediaTypesOf, type SearchType } from '@archeion/shared';

import type { NodeSortKey } from '../../application/nodes/nodeRepository';
import type { LocatedEntry, NodeViews, SearchViewQuery, TimeSortKey, ViewQuery } from '../../application/views/nodeViews';
import type { Database } from './database';
import { isVisible, nodeColumns } from './drizzleNodeRepository';
import { isActiveShareLink } from './drizzleShareLinkRepository';
import { toDriveNode, toNodeId, type NodeRow } from './rowMapping';
import { nodes, shareLinks } from './schema';

type LocatedRow = NodeRow & {
	readonly kindOrder: number;
	readonly nameKey: string;
	readonly locationName: string;
	readonly locationParentId: string | null;
	readonly sharedUntil: Date | null;
};

// The folder each node sits in. An inner join, so the root, which sits nowhere, never shows up.
const location = alias(nodes, 'location');

const isActiveLinkOfNode = and(eq(shareLinks.nodeId, nodes.id), isActiveShareLink);

const locatedColumns = {
	...nodeColumns,
	kindOrder: nodes.kindOrder,
	nameKey: nodes.nameKey,
	locationName: location.name,
	locationParentId: location.parentId,
	sharedUntil: sql<Date | null>`(select max(${shareLinks.expiresAt}) from ${shareLinks} where ${isActiveLinkOfNode})`.mapWith(shareLinks.expiresAt),
};

// Escapes LIKE's wildcards, so a search for "50%" or "a_b" finds those characters as typed.
const LIKE_SPECIAL_CHARACTERS = /[\\%_]/g;

export function createNodeViews(database: Database): NodeViews {
	return { listStarred, listRecentFiles, listShared, search };

	async function listStarred(query: ViewQuery<TimeSortKey>): Promise<ReadonlyArray<LocatedEntry<TimeSortKey>>> {
		const isAfterCursor = query.after === null ? undefined : comesBefore(nodes.starredAt, query.after);
		const rows = await selectLocated()
			.where(and(eq(nodes.ownerId, query.ownerId), isVisible, isNotNull(nodes.starredAt), isAfterCursor))
			.orderBy(desc(nodes.starredAt), desc(nodes.id))
			.limit(query.limit);

		return rows.map(toStarredEntry);
	}

	async function listRecentFiles(query: ViewQuery<TimeSortKey>): Promise<ReadonlyArray<LocatedEntry<TimeSortKey>>> {
		const isAfterCursor = query.after === null ? undefined : comesBefore(nodes.updatedAt, query.after);
		const rows = await selectLocated()
			.where(and(eq(nodes.ownerId, query.ownerId), eq(nodes.kind, 'file'), isVisible, isAfterCursor))
			.orderBy(desc(nodes.updatedAt), desc(nodes.id))
			.limit(query.limit);

		return rows.map((row) => toLocatedEntry(row, { at: row.updatedAt, id: toNodeId(row.id) }));
	}

	async function listShared(query: ViewQuery<NodeSortKey>): Promise<ReadonlyArray<LocatedEntry<NodeSortKey>>> {
		const hasActiveLink = exists(database.select({ id: shareLinks.id }).from(shareLinks).where(isActiveLinkOfNode));
		const isAfterCursor = query.after === null ? undefined : comesAfterByName(query.after);
		const rows = await selectLocated()
			.where(and(eq(nodes.ownerId, query.ownerId), isVisible, hasActiveLink, isAfterCursor))
			.orderBy(asc(nodes.kindOrder), asc(nodes.nameKey), asc(nodes.id))
			.limit(query.limit);

		return rows.map(toNameSortedEntry);
	}

	async function search(query: SearchViewQuery): Promise<ReadonlyArray<LocatedEntry<NodeSortKey>>> {
		const pattern = `%${query.text.toLowerCase().replace(LIKE_SPECIAL_CHARACTERS, '\\$&')}%`;
		const isMatch = sql`${nodes.nameKey} like ${pattern}`;
		const isAfterCursor = query.after === null ? undefined : comesAfterByName(query.after);
		const isOfType = query.type === null ? undefined : typeFilterOf(query.type);
		const isRecentEnough = query.modifiedSince === null ? undefined : gte(nodes.updatedAt, query.modifiedSince);
		const rows = await selectLocated()
			.where(and(eq(nodes.ownerId, query.ownerId), isVisible, isMatch, isOfType, isRecentEnough, isAfterCursor))
			.orderBy(asc(nodes.kindOrder), asc(nodes.nameKey), asc(nodes.id))
			.limit(query.limit);

		return rows.map(toNameSortedEntry);
	}

	function selectLocated(): ReturnType<typeof buildLocatedSelect> {
		return buildLocatedSelect(database);
	}
}

function buildLocatedSelect(database: Database) {
	return database.select(locatedColumns).from(nodes).innerJoin(location, eq(location.id, nodes.parentId)).$dynamic();
}

// Folders, images by their media type's prefix, the other kinds by the media types they list.
function typeFilterOf(type: SearchType): SQL | undefined {
	if (type === 'folder') {
		return eq(nodes.kind, 'folder');
	}

	const mediaType = sql`split_part(${nodes.contentType}, ';', 1)`;

	if (type === 'image') {
		return and(eq(nodes.kind, 'file'), sql`${mediaType} like ${`${IMAGE_TYPE_PREFIX}%`}`);
	}

	return and(eq(nodes.kind, 'file'), inArray(mediaType, [...mediaTypesOf(type)]));
}

// Keyset pagination, newest first: strictly older than the last row of the previous page.
function comesBefore(column: typeof nodes.updatedAt | typeof nodes.starredAt, sortKey: TimeSortKey): SQL {
	return sql`(${column}, ${nodes.id}) < (${sortKey.at.toISOString()}::timestamptz, ${sortKey.id}::uuid)`;
}

function comesAfterByName(sortKey: NodeSortKey): SQL {
	return sql`(${nodes.kindOrder}, ${nodes.nameKey}, ${nodes.id}) > (${sortKey.kindOrder}, ${sortKey.nameKey}, ${sortKey.id}::uuid)`;
}

function toStarredEntry(row: LocatedRow): LocatedEntry<TimeSortKey> {
	// The query only takes starred rows.
	if (row.starredAt === null) {
		throw new Error(`Node ${row.id} was listed as a favorite without a star`);
	}

	return toLocatedEntry(row, { at: row.starredAt, id: toNodeId(row.id) });
}

function toNameSortedEntry(row: LocatedRow): LocatedEntry<NodeSortKey> {
	return toLocatedEntry(row, { kindOrder: row.kindOrder, nameKey: row.nameKey, id: toNodeId(row.id) });
}

function toLocatedEntry<TSortKey>(row: LocatedRow, sortKey: TSortKey): LocatedEntry<TSortKey> {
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
