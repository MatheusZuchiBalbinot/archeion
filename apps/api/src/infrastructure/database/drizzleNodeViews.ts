import { and, asc, desc, eq, exists, gt, gte, inArray, isNotNull, isNull, lt, not, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';

import {
	collectionIdSchema,
	IMAGE_TYPE_PREFIX,
	type DocumentSort,
	type NodeEventKind,
	type SharedSummary,
	type StorageTotals,
	type UserId,
} from '@archeion/shared';

import type { NodeSortKey } from '../../application/nodes/nodeRepository';
import type {
	ActivityEntry,
	ActivitySortKey,
	ActivityViewQuery,
	AlbumOpenings,
	CollectionItemsQuery,
	CollectionSortKey,
	ContentMatch,
	ContentScope,
	ContentSearchQuery,
	DocumentEntry,
	DocumentViewQuery,
	EndingUploadLink,
	ExpiringLink,
	FilesReceived,
	FolderSpace,
	LinkOpenings,
	LocatedEntry,
	NodeViews,
	PhotoEntry,
	SearchViewQuery,
	TimeSortKey,
	ViewQuery,
} from '../../application/views/nodeViews';
import { HIGHLIGHT_START, HIGHLIGHT_STOP, splitHighlights } from '../../domain/search/highlight';
import { assertUnreachable } from '../../lib/assertUnreachable';
import type { Database } from './database';
import { fieldsColumns, isCurrentFields, toStoredFields, type FieldsRow } from './drizzleFileFieldsRepository';
import { isVisible, nodeColumns } from './drizzleNodeRepository';
import { isActiveShareLink } from './drizzleShareLinkRepository';
import { itemTypeIs, nameContains, sizeIn } from './nodeFilters';
import { toDriveNode, toNodeId, type NodeRow } from './rowMapping';
import { albumLinks, collectionItems, collections, fileContents, fileFields, nodeEvents, nodes, shareLinks, uploadLinks } from './schema';

type LocatedRow = NodeRow & {
	readonly kindOrder: number;
	readonly nameKey: string;
	readonly locationName: string;
	readonly locationParentId: string | null;
	readonly sharedUntil: Date | null;
};

// The folder each node sits in. An inner join, so the root, which sits nowhere, never shows up.
const location = alias(nodes, 'location');
// The folder an item was moved to, read with its current name.
const destination = alias(nodes, 'destination');

// From here a name is close enough to what was typed to be offered: two letters swapped or a
// missing accent pass (about 0.45 and 0.55), an unrelated word does not (0.1 to 0.2).
const MIN_NAME_CLOSENESS = 0.4;

const isActiveLinkOfNode = and(eq(shareLinks.nodeId, nodes.id), isActiveShareLink);

const locatedColumns = {
	...nodeColumns,
	kindOrder: nodes.kindOrder,
	nameKey: nodes.nameKey,
	locationName: location.name,
	locationParentId: location.parentId,
	sharedUntil: sql<Date | null>`(select max(${shareLinks.expiresAt}) from ${shareLinks} where ${isActiveLinkOfNode})`.mapWith(shareLinks.expiresAt),
};

type ActivityRow = LocatedRow & {
	readonly eventId: string;
	readonly eventKind: NodeEventKind;
	readonly eventAt: Date;
	readonly eventName: string | null;
	readonly eventRewoundTo: Date | null;
	readonly destinationId: string | null;
	readonly destinationName: string | null;
	readonly destinationIsRoot: boolean;
};

// A couple of short fragments around the matches, marked so the API can split them safely.
const HEADLINE_OPTIONS = `StartSel=${HIGHLIGHT_START}, StopSel=${HIGHLIGHT_STOP}, MaxWords=22, MinWords=8, MaxFragments=2, FragmentDelimiter=" … "`;
const SNIPPET_SCAN_CHARACTERS = 200_000;

// Rows of the space query, which Drizzle returns untyped and in snake_case. Sums come back as text.
const folderSpaceRowSchema = z.object({ folder_id: z.string().nullable(), folder_name: z.string().nullable(), bytes: z.coerce.number() });

const storageTotalsRowSchema = z.object({
	copies_bytes: z.coerce.number(),
	copies_files: z.coerce.number(),
	stale_bytes: z.coerce.number(),
	stale_files: z.coerce.number(),
});

const sharedSummaryRowSchema = z.object({ items: z.coerce.number(), expiring_soon: z.coerce.number() });

type FilesReceivedRow = {
	readonly folderId: string;
	readonly folderName: string;
	readonly folderParentId: string | null;
	readonly files: number;
	readonly lastAt: Date;
};

export function createNodeViews(database: Database): NodeViews {
	return {
		listLinkOpenings,
		listFilesReceived,
		listAlbumOpenings,
		listCollectionItems,
		listDocuments,
		listExpiringLinks,
		listEndingUploadLinks,
		listStarred,
		listRecentFiles,
		listShared,
		search,
		searchContent,
		searchSimilarNames,
		listPhotos,
		listActivity,
		listLargestFiles,
		listStaleFiles,
		listPossibleDuplicates,
		spaceByTopFolder,
		storageTotals,
		summarizeShared,
	};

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

	async function listCollectionItems(query: CollectionItemsQuery): Promise<ReadonlyArray<LocatedEntry<CollectionSortKey>>> {
		const isInOwnCollection = and(eq(collectionItems.nodeId, nodes.id), eq(collectionItems.collectionId, query.collectionId));
		const isAfterCursor =
			query.after === null ? undefined : sql`(${collectionItems.position}, ${nodes.id}) > (${query.after.position}, ${query.after.id}::uuid)`;
		const rows = await database
			.select({ ...locatedColumns, position: collectionItems.position })
			.from(nodes)
			.innerJoin(location, eq(location.id, nodes.parentId))
			.innerJoin(collectionItems, isInOwnCollection)
			.where(and(eq(nodes.ownerId, query.ownerId), isVisible, isAfterCursor))
			.orderBy(asc(collectionItems.position), asc(nodes.id))
			.limit(query.limit);

		return rows.map((row) => toLocatedEntry(row, { position: row.position, id: toNodeId(row.id) }));
	}

	async function listDocuments(query: DocumentViewQuery): Promise<ReadonlyArray<DocumentEntry>> {
		const sortValue = documentSortValue(query.sort);
		const conditions = [
			eq(nodes.ownerId, query.ownerId),
			isVisible,
			query.kind === null ? undefined : eq(fileFields.documentKind, query.kind),
			query.month === null ? undefined : inMonth(query.month),
			query.minAmountCents === null ? undefined : gte(fileFields.amountCents, query.minAmountCents),
			query.after === null ? undefined : sql`(${sortValue}, ${nodes.id}) < (${query.after.value}, ${query.after.id}::uuid)`,
		];
		const rows = await database
			.select({ ...locatedColumns, ...fieldsColumns, sortValue })
			.from(nodes)
			.innerJoin(location, eq(location.id, nodes.parentId))
			.innerJoin(fileFields, isCurrentFields)
			.where(and(...conditions))
			.orderBy(desc(sortValue), desc(nodes.id))
			.limit(query.limit);

		return rows.map(toDocumentEntry);
	}

	async function search(query: SearchViewQuery): Promise<ReadonlyArray<LocatedEntry<NodeSortKey>>> {
		const isMatch = nameContains(query.text);
		const isAfterCursor = query.after === null ? undefined : comesAfterByName(query.after);
		const isOfType = query.type === null ? undefined : itemTypeIs(query.type);
		const isRecentEnough = query.modifiedSince === null ? undefined : gte(nodes.updatedAt, query.modifiedSince);
		const isOfSize = query.size === null ? undefined : sizeIn(query.size);
		const rows = await selectLocated()
			.where(and(eq(nodes.ownerId, query.ownerId), isVisible, isMatch, isOfType, isRecentEnough, isOfSize, isAfterCursor))
			.orderBy(asc(nodes.kindOrder), asc(nodes.nameKey), asc(nodes.id))
			.limit(query.limit);

		return rows.map(toNameSortedEntry);
	}

	async function searchSimilarNames(ownerId: UserId, text: string, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>> {
		const typed = text.toLowerCase();
		// How much of the name's closest stretch the typed text matches, by its letter triples.
		const closeness = sql<number>`word_similarity(${typed}, ${nodes.nameKey})`;
		const rows = await selectLocated()
			.where(and(eq(nodes.ownerId, ownerId), isVisible, sql`${closeness} >= ${MIN_NAME_CLOSENESS}`, not(nameContains(text))))
			.orderBy(desc(closeness), asc(nodes.nameKey), asc(nodes.id))
			.limit(limit);

		return rows.map(toUnsortedEntry);
	}

	async function searchContent(query: ContentSearchQuery): Promise<ReadonlyArray<ContentMatch>> {
		const terms = sql`websearch_to_tsquery('simple', ${query.text})`;
		const isCurrentText = and(eq(fileContents.storageKey, nodes.storageKey), eq(fileContents.status, 'ready'));
		const rows = await database
			.select({
				...locatedColumns,
				// Only the start of a long text is scanned for the snippet: the match itself is found in full.
				snippet: sql<string>`ts_headline('simple', left(${fileContents.text}, ${SNIPPET_SCAN_CHARACTERS}), ${terms}, ${HEADLINE_OPTIONS})`,
			})
			.from(fileContents)
			.innerJoin(nodes, eq(nodes.id, fileContents.nodeId))
			.innerJoin(location, eq(location.id, nodes.parentId))
			.where(
				and(
					eq(fileContents.ownerId, query.ownerId),
					eq(nodes.ownerId, query.ownerId),
					isVisible,
					isCurrentText,
					sql`${fileContents.search} @@ ${terms}`,
					scopeFilterOf(query),
				),
			)
			.orderBy(desc(sql`ts_rank(${fileContents.search}, ${terms})`), asc(nodes.nameKey), asc(nodes.id))
			.limit(query.limit);

		return rows.map(toContentMatch);
	}

	async function listPhotos(query: ViewQuery<TimeSortKey>): Promise<ReadonlyArray<PhotoEntry>> {
		const shownAt = sql`coalesce(${fileContents.takenAt}, ${nodes.createdAt})`;
		const isAfterCursor =
			query.after === null ? undefined : sql`(${shownAt}, ${nodes.id}) < (${query.after.at.toISOString()}::timestamptz, ${query.after.id}::uuid)`;
		const isCurrentContent = and(eq(fileContents.nodeId, nodes.id), eq(fileContents.storageKey, nodes.storageKey));
		const rows = await database
			.select({ ...locatedColumns, takenAt: fileContents.takenAt, shownAt: sql<Date>`${shownAt}`.mapWith(nodes.createdAt) })
			.from(nodes)
			.innerJoin(location, eq(location.id, nodes.parentId))
			.leftJoin(fileContents, isCurrentContent)
			.where(
				and(
					eq(nodes.ownerId, query.ownerId),
					eq(nodes.kind, 'file'),
					isVisible,
					sql`${nodes.contentType} like ${IMAGE_TYPE_PREFIX + '%'}`,
					isAfterCursor,
				),
			)
			.orderBy(desc(shownAt), desc(nodes.id))
			.limit(query.limit);

		return rows.map(toPhotoEntry);
	}

	async function listActivity(query: ActivityViewQuery): Promise<ReadonlyArray<ActivityEntry>> {
		const isAfterCursor = query.after === null ? undefined : eventComesBefore(query.after);
		const isOfKind = query.eventKinds === null ? undefined : inArray(nodeEvents.kind, [...query.eventKinds]);
		const rows = await database
			.select({
				...locatedColumns,
				eventId: nodeEvents.id,
				eventKind: nodeEvents.kind,
				eventAt: nodeEvents.createdAt,
				eventName: nodeEvents.name,
				eventRewoundTo: nodeEvents.rewoundTo,
				destinationId: destination.id,
				destinationName: destination.name,
				destinationIsRoot: sql<boolean>`${destination.parentId} is null`,
			})
			.from(nodeEvents)
			.innerJoin(nodes, eq(nodes.id, nodeEvents.nodeId))
			.innerJoin(location, eq(location.id, nodes.parentId))
			.leftJoin(destination, eq(destination.id, nodeEvents.folderId))
			.where(and(eq(nodeEvents.ownerId, query.ownerId), isVisible, isAfterCursor, isOfKind))
			.orderBy(desc(nodeEvents.createdAt), desc(nodeEvents.id))
			.limit(query.limit);

		return rows.map(toActivityEntry);
	}

	async function listLargestFiles(ownerId: UserId, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>> {
		const rows = await selectLocated()
			.where(and(eq(nodes.ownerId, ownerId), eq(nodes.kind, 'file'), isVisible))
			.orderBy(desc(nodes.sizeBytes), asc(nodes.nameKey), asc(nodes.id))
			.limit(limit);

		return rows.map(toUnsortedEntry);
	}

	async function listStaleFiles(ownerId: UserId, unchangedSince: Date, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>> {
		const rows = await selectLocated()
			.where(and(eq(nodes.ownerId, ownerId), eq(nodes.kind, 'file'), isVisible, lt(nodes.updatedAt, unchangedSince)))
			.orderBy(desc(nodes.sizeBytes), asc(nodes.nameKey), asc(nodes.id))
			.limit(limit);

		return rows.map(toUnsortedEntry);
	}

	async function listPossibleDuplicates(ownerId: UserId, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>> {
		const twin = alias(nodes, 'twin');
		const hasTwin = exists(
			database
				.select({ id: twin.id })
				.from(twin)
				.where(
					and(
						eq(twin.ownerId, ownerId),
						eq(twin.kind, 'file'),
						eq(twin.status, 'ready'),
						sql`${twin.deletedAt} is null`,
						eq(twin.nameKey, nodes.nameKey),
						eq(twin.sizeBytes, nodes.sizeBytes),
						sql`${twin.id} <> ${nodes.id}`,
					),
				),
		);
		const rows = await selectLocated()
			.where(and(eq(nodes.ownerId, ownerId), eq(nodes.kind, 'file'), isVisible, hasTwin))
			.orderBy(desc(nodes.sizeBytes), asc(nodes.nameKey), asc(nodes.id))
			.limit(limit);

		return rows.map(toUnsortedEntry);
	}

	async function spaceByTopFolder(ownerId: UserId, limit: number): Promise<ReadonlyArray<FolderSpace>> {
		// Each folder at the root with everything under it, then the root's own files on their own.
		const result = await database.execute(sql`
			with recursive under_top as (
				select top.id as top_id, top.id as node_id
				from nodes top
				join nodes root on root.id = top.parent_id and root.parent_id is null
				where top.owner_id = ${ownerId} and top.kind = 'folder' and top.deleted_at is null
				union all
				select under_top.top_id, child.id
				from nodes child
				join under_top on child.parent_id = under_top.node_id
				where child.deleted_at is null
			)
			select top.id as folder_id, top.name as folder_name, coalesce(sum(item.size_bytes) filter (where item.kind = 'file' and item.status = 'ready'), 0) as bytes
			from under_top
			join nodes item on item.id = under_top.node_id
			join nodes top on top.id = under_top.top_id
			group by top.id, top.name
			union all
			select null, null, coalesce(sum(file.size_bytes), 0)
			from nodes file
			join nodes root on root.id = file.parent_id and root.parent_id is null
			where file.owner_id = ${ownerId} and file.kind = 'file' and file.status = 'ready' and file.deleted_at is null
			order by bytes desc
			limit ${limit}
		`);

		return result.rows.map(parseFolderSpaceRow).filter((space) => space.bytes > 0);
	}

	async function storageTotals(ownerId: UserId, unchangedSince: Date): Promise<StorageTotals> {
		// Copies by the same rule as listPossibleDuplicates: a name (ignoring case) and a size in common.
		const result = await database.execute(sql`
			with file as (
				select name_key, size_bytes, updated_at
				from nodes
				where owner_id = ${ownerId} and kind = 'file' and status = 'ready' and deleted_at is null
			),
			copies as (
				select size_bytes, count(*) - 1 as extra
				from file
				group by name_key, size_bytes
				having count(*) > 1
			)
			select
				(select coalesce(sum(size_bytes * extra), 0) from copies) as copies_bytes,
				(select coalesce(sum(extra), 0) from copies) as copies_files,
				(select coalesce(sum(size_bytes), 0) from file where updated_at < ${unchangedSince}) as stale_bytes,
				(select count(*) from file where updated_at < ${unchangedSince}) as stale_files
		`);
		const row = storageTotalsRowSchema.parse(result.rows[0]);

		return { copiesBytes: row.copies_bytes, copiesFiles: row.copies_files, staleBytes: row.stale_bytes, staleFiles: row.stale_files };
	}

	async function summarizeShared(ownerId: UserId, soon: Date): Promise<SharedSummary> {
		const result = await database.execute(sql`
			select count(*) as items, count(*) filter (where shared.until <= ${soon}) as expiring_soon
			from (
				select max(${shareLinks.expiresAt}) as until
				from ${shareLinks}
				join ${nodes} on ${nodes.id} = ${shareLinks.nodeId}
				where ${nodes.ownerId} = ${ownerId} and ${isVisible} and ${isActiveShareLink}
				group by ${shareLinks.nodeId}
			) shared
		`);
		const row = sharedSummaryRowSchema.parse(result.rows[0]);

		return { items: row.items, expiringSoon: row.expiring_soon };
	}

	async function listLinkOpenings(ownerId: UserId, since: Date, limit: number): Promise<ReadonlyArray<LinkOpenings>> {
		const openings = sql<number>`count(${nodeEvents.id})::int`;
		const lastAt = sql<Date>`max(${nodeEvents.createdAt})`.mapWith(nodeEvents.createdAt);
		const rows = await database
			.select({ ...locatedColumns, openings, lastAt })
			.from(nodeEvents)
			.innerJoin(nodes, eq(nodes.id, nodeEvents.nodeId))
			.innerJoin(location, eq(location.id, nodes.parentId))
			.where(and(eq(nodeEvents.ownerId, ownerId), eq(nodeEvents.kind, 'link_opened'), gt(nodeEvents.createdAt, since), isVisible))
			.groupBy(nodes.id, location.id)
			.orderBy(desc(lastAt))
			.limit(limit);

		return rows.map((row) => ({ ...toUnsortedEntry(row), count: row.openings, lastAt: row.lastAt }));
	}

	async function listAlbumOpenings(ownerId: UserId, since: Date, limit: number): Promise<ReadonlyArray<AlbumOpenings>> {
		const openings = sql<number>`sum(${albumLinks.accessCount})::int`;
		const lastAt = sql<Date>`max(${albumLinks.lastAccessedAt})`.mapWith(albumLinks.lastAccessedAt);
		const rows = await database
			.select({ id: collections.id, name: collections.name, openings, lastAt })
			.from(albumLinks)
			.innerJoin(collections, eq(collections.id, albumLinks.collectionId))
			.where(and(eq(collections.ownerId, ownerId), gt(albumLinks.lastAccessedAt, since)))
			.groupBy(collections.id)
			.orderBy(desc(lastAt))
			.limit(limit);

		return rows.map((row) => ({ collection: { id: collectionIdSchema.parse(row.id), name: row.name }, count: row.openings, lastAt: row.lastAt }));
	}

	async function listFilesReceived(ownerId: UserId, since: Date, limit: number): Promise<ReadonlyArray<FilesReceived>> {
		const files = sql<number>`count(${nodeEvents.id})::int`;
		const lastAt = sql<Date>`max(${nodeEvents.createdAt})`.mapWith(nodeEvents.createdAt);
		const rows = await database
			.select({ folderId: location.id, folderName: location.name, folderParentId: location.parentId, files, lastAt })
			.from(nodeEvents)
			.innerJoin(nodes, eq(nodes.id, nodeEvents.nodeId))
			.innerJoin(location, eq(location.id, nodes.parentId))
			.where(and(eq(nodeEvents.ownerId, ownerId), eq(nodeEvents.kind, 'received'), gt(nodeEvents.createdAt, since), isVisible))
			.groupBy(location.id)
			.orderBy(desc(lastAt))
			.limit(limit);

		return rows.map(toFilesReceived);
	}

	async function listExpiringLinks(ownerId: UserId, before: Date, limit: number): Promise<ReadonlyArray<ExpiringLink>> {
		const expiresAt = sql<Date>`min(${shareLinks.expiresAt})`.mapWith(shareLinks.expiresAt);
		const isEndingLink = and(eq(shareLinks.nodeId, nodes.id), isActiveShareLink, lt(shareLinks.expiresAt, before));
		const rows = await database
			.select({ ...locatedColumns, expiresAt })
			.from(nodes)
			.innerJoin(location, eq(location.id, nodes.parentId))
			.innerJoin(shareLinks, isEndingLink)
			.where(and(eq(nodes.ownerId, ownerId), isVisible))
			.groupBy(nodes.id, location.id)
			.orderBy(asc(expiresAt))
			.limit(limit);

		return rows.map((row) => ({ ...toUnsortedEntry(row), expiresAt: row.expiresAt }));
	}

	// A request for files still open, its folder outside the trash, ending before the date.
	async function listEndingUploadLinks(ownerId: UserId, before: Date, limit: number): Promise<ReadonlyArray<EndingUploadLink>> {
		const isWorking = and(
			isNull(uploadLinks.revokedAt),
			gt(uploadLinks.expiresAt, sql`now()`),
			lt(uploadLinks.filesReceived, uploadLinks.maxFiles),
			lt(uploadLinks.expiresAt, before),
		);
		const rows = await database
			.select({
				folderId: nodes.id,
				folderName: nodes.name,
				folderParentId: nodes.parentId,
				filesReceived: uploadLinks.filesReceived,
				expiresAt: uploadLinks.expiresAt,
			})
			.from(uploadLinks)
			.innerJoin(nodes, eq(nodes.id, uploadLinks.folderId))
			.where(and(eq(nodes.ownerId, ownerId), isVisible, isWorking))
			.orderBy(asc(uploadLinks.expiresAt))
			.limit(limit);

		return rows.map((row) => ({
			folder: { id: toNodeId(row.folderId), name: row.folderName, isRoot: row.folderParentId === null },
			filesReceived: row.filesReceived,
			expiresAt: row.expiresAt,
		}));
	}

	function selectLocated(): ReturnType<typeof buildLocatedSelect> {
		return buildLocatedSelect(database);
	}
}

// The sorted value as text that sorts as the value does: the ISO date, or the amount zero-padded.
// A document without it gets the lowest value, so it comes last.
function documentSortValue(sort: DocumentSort): SQL<string> {
	if (sort === 'date') {
		return sql<string>`coalesce(${fileFields.documentDate}::text, '')`;
	}

	return sql<string>`coalesce(lpad(${fileFields.amountCents}::text, 20, '0'), '')`;
}

function inMonth(month: string): SQL {
	const firstDay = `${month}-01`;

	return sql`${fileFields.documentDate} >= ${firstDay}::date and ${fileFields.documentDate} < ${firstDay}::date + interval '1 month'`;
}

function toDocumentEntry(row: LocatedRow & FieldsRow & { readonly sortValue: string }): DocumentEntry {
	return { ...toLocatedEntry(row, { value: row.sortValue, id: toNodeId(row.id) }), fields: toStoredFields(row) };
}

function buildLocatedSelect(database: Database) {
	return database.select(locatedColumns).from(nodes).innerJoin(location, eq(location.id, nodes.parentId)).$dynamic();
}

// Folders, images by their media type's prefix, the other kinds by the media types they list.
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

function scopeFilterOf(query: ContentSearchQuery): SQL | undefined {
	const { scope } = query;

	switch (scope.kind) {
		case 'everywhere':
			return undefined;
		case 'folder':
			return sql`${nodes.id} in (${subtreeOf(query.ownerId, scope)})`;
		case 'shared':
			return sql`exists (select 1 from ${shareLinks} where ${isActiveLinkOfNode})`;
		case 'starred':
			return isNotNull(nodes.starredAt);
		default:
			return assertUnreachable(scope);
	}
}

// The folder and everything under it, outside the trash.
function subtreeOf(ownerId: UserId, scope: Extract<ContentScope, { kind: 'folder' }>): SQL {
	return sql`
		with recursive subtree as (
			select id from nodes where id = ${scope.folderId} and owner_id = ${ownerId} and deleted_at is null
			union all
			select child.id from nodes child join subtree on child.parent_id = subtree.id where child.deleted_at is null
		)
		select id from subtree
	`;
}

function toContentMatch(row: LocatedRow & { readonly snippet: string }): ContentMatch {
	return { ...toLocatedEntry(row, null), snippet: splitHighlights(row.snippet) };
}

function toPhotoEntry(row: LocatedRow & { readonly takenAt: Date | null; readonly shownAt: Date }): PhotoEntry {
	return { ...toLocatedEntry(row, { at: row.shownAt, id: toNodeId(row.id) }), takenAt: row.takenAt };
}

function toActivityEntry(row: ActivityRow): ActivityEntry {
	const { destinationId, destinationName } = row;
	const folder =
		destinationId === null || destinationName === null ? null : { id: toNodeId(destinationId), name: destinationName, isRoot: row.destinationIsRoot };
	const event = { kind: row.eventKind, at: row.eventAt, name: row.eventName, folder, rewoundTo: row.eventRewoundTo };

	return { ...toLocatedEntry(row, { at: row.eventAt, eventId: row.eventId }), event };
}

function eventComesBefore(sortKey: ActivitySortKey): SQL {
	return sql`(${nodeEvents.createdAt}, ${nodeEvents.id}) < (${sortKey.at.toISOString()}::timestamptz, ${sortKey.eventId}::uuid)`;
}

function toFilesReceived(row: FilesReceivedRow): FilesReceived {
	const folder = { id: toNodeId(row.folderId), name: row.folderName, isRoot: row.folderParentId === null };

	return { folder, count: row.files, lastAt: row.lastAt };
}

// The storage page's lists are short and whole: no cursor to keep.
function toUnsortedEntry(row: LocatedRow): LocatedEntry<null> {
	return toLocatedEntry(row, null);
}

function parseFolderSpaceRow(row: unknown): FolderSpace {
	const { folder_id: folderId, folder_name: folderName, bytes } = folderSpaceRowSchema.parse(row);
	const folder = folderId === null || folderName === null ? null : { id: toNodeId(folderId), name: folderName, isRoot: false };

	return { folder, bytes };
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
