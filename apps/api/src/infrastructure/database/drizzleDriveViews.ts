import { and, asc, desc, eq, gte, isNotNull, not, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';

import {
	IMAGE_TYPE_PREFIX,
	NODE_KIND,
	SEARCH_SCOPE,
	type ItemType,
	type SharedSummary,
	type UserId,
} from '@archeion/shared';

import type { NodeSortKey } from '../../application/nodes/nodeRepository';
import type { ItemTypeCounts } from '../../application/shared/itemTypeCounts';
import type { LocatedEntry, TimeSortKey, ViewQuery } from '../../application/shared/located';
import type { InstantText } from '../../application/shared/opaqueCursor';
import type {
	ContentMatch,
	ContentSearchQuery,
	DriveViews,
	PhotoEntry,
	SearchArea,
	SearchViewQuery,
	TypedView,
	TypedViewQuery,
} from '../../application/views/driveViews';
import { STATUS, TYPED_VIEW } from '../../constants/archeion';
import { HIGHLIGHT_START, HIGHLIGHT_STOP, splitHighlights } from '../../domain/search/highlight';
import { assertUnreachable } from '../../lib/assertUnreachable';
import { isVisible, ownedBy, reachableBy } from './access';
import { withoutPageMarkers } from './contentText';
import type { Database } from './database';
import { isActiveShareLink } from './drizzleShareLinkRepository';
import { itemTypeCountColumns } from './itemTypeCounts';
import {
	comesAfterByName,
	comesBefore,
	hasFolder,
	instantText,
	isActiveLinkOfNode,
	isOnPage,
	locatedColumns,
	location,
	selectLocated,
	toLocatedEntry,
	toNameSortedEntry,
	toUnsortedEntry,
	type LocatedRow,
} from './locatedRows';
import { itemTypeIs, nameContains, sizeIn } from './nodeFilters';
import { firstRow, toNodeId } from './rowMapping';
import { fileContents, nodes, shareLinks } from './schema';
import { subtreeIdsOf } from './subtree';

// From here a name is close enough to what was typed to be offered: two letters swapped or a
// missing accent pass (about 0.45 and 0.55), an unrelated word does not (0.1 to 0.2).
const MIN_NAME_CLOSENESS = 0.4;

// A couple of short fragments around the matches, marked so the API can split them safely.
const HEADLINE_OPTIONS = `StartSel=${HIGHLIGHT_START}, StopSel=${HIGHLIGHT_STOP}, MaxWords=22, MinWords=8, MaxFragments=2, FragmentDelimiter=" … "`;
const SNIPPET_SCAN_CHARACTERS = 200_000;

const sharedSummaryRowSchema = z.object({ items: z.coerce.number(), expiring_soon: z.coerce.number() });

export function createDriveViews(database: Database): DriveViews {
	return {
		listStarred,
		listRecentFiles,
		listShared,
		countTypes,
		summarizeShared,
		listPhotos,
		search,
		searchSimilarNames,
		searchContent,
	};

	async function listStarred(query: TypedViewQuery<TimeSortKey>): Promise<ReadonlyArray<LocatedEntry<TimeSortKey>>> {
		const isAfterCursor = query.after === null ? undefined : comesBefore(nodes.starredAt, query.after);
		const rows = await database
			.select({ ...locatedColumns, sortAt: instantText(nodes.starredAt) })
			.from(nodes)
			.innerJoin(location, eq(location.id, nodes.parentId))
			.where(and(isInView(query.ownerId, TYPED_VIEW.starred), isOfType(query.type), isAfterCursor))
			.orderBy(desc(nodes.starredAt), desc(nodes.id))
			.limit(query.limit);

		return rows.map(toStarredEntry);
	}

	async function listRecentFiles(
		query: TypedViewQuery<TimeSortKey>,
	): Promise<ReadonlyArray<LocatedEntry<TimeSortKey>>> {
		const isAfterCursor = query.after === null ? undefined : comesBefore(nodes.updatedAt, query.after);
		const rows = await database
			.select({ ...locatedColumns, sortAt: instantText(nodes.updatedAt) })
			.from(nodes)
			.innerJoin(location, eq(location.id, nodes.parentId))
			.where(and(isInView(query.ownerId, TYPED_VIEW.recent), isOfType(query.type), isAfterCursor))
			.orderBy(desc(nodes.updatedAt), desc(nodes.id))
			.limit(query.limit);

		return rows.map((row) => toLocatedEntry(row, { at: row.sortAt, id: toNodeId(row.id) }));
	}

	async function listShared(query: TypedViewQuery<NodeSortKey>): Promise<ReadonlyArray<LocatedEntry<NodeSortKey>>> {
		const isAfterCursor = query.after === null ? undefined : comesAfterByName(query.after);
		const rows = await selectLocated(database)
			.where(and(isInView(query.ownerId, TYPED_VIEW.shared), isOfType(query.type), isAfterCursor))
			.orderBy(asc(nodes.kindOrder), asc(nodes.nameKey), asc(nodes.id))
			.limit(query.limit);

		return rows.map(toNameSortedEntry);
	}

	async function countTypes(ownerId: UserId, view: TypedView): Promise<ItemTypeCounts> {
		const rows = await database.select(itemTypeCountColumns()).from(nodes).where(isInView(ownerId, view));

		return firstRow(rows, 'Counting the item types');
	}

	async function summarizeShared(ownerId: UserId, soon: Date): Promise<SharedSummary> {
		const result = await database.execute(sql`
			select count(*) as items, count(*) filter (where shared.until <= ${soon}) as expiring_soon
			from (
				select max(${shareLinks.expiresAt}) as until
				from ${shareLinks}
				join ${nodes} on ${nodes.id} = ${shareLinks.nodeId}
				where ${reachableBy(ownerId)} and ${isVisible} and ${isActiveShareLink}
				group by ${shareLinks.nodeId}
			) shared
		`);
		const row = sharedSummaryRowSchema.parse(result.rows[0]);

		return { items: row.items, expiringSoon: row.expiring_soon };
	}

	async function listPhotos(query: ViewQuery<TimeSortKey>): Promise<ReadonlyArray<PhotoEntry>> {
		const shownAt = sql`coalesce(${fileContents.takenAt}, ${nodes.createdAt})`;
		const isAfterCursor = query.after === null ? undefined : comesBefore(shownAt, query.after);
		const isCurrentContent = and(eq(fileContents.nodeId, nodes.id), eq(fileContents.storageKey, nodes.storageKey));
		const isImage = sql`${nodes.contentType} like ${IMAGE_TYPE_PREFIX + '%'}`;
		const order = [desc(shownAt), desc(nodes.id)];
		const pageIds = database
			.select({ id: nodes.id })
			.from(nodes)
			.leftJoin(fileContents, isCurrentContent)
			.where(
				and(reachableBy(query.ownerId), eq(nodes.kind, NODE_KIND.file), isVisible, hasFolder, isImage, isAfterCursor),
			)
			.orderBy(...order)
			.limit(query.limit);
		const rows = await database
			.select({ ...locatedColumns, takenAt: fileContents.takenAt, sortAt: instantText(shownAt) })
			.from(nodes)
			.innerJoin(location, eq(location.id, nodes.parentId))
			.leftJoin(fileContents, isCurrentContent)
			.where(isOnPage(pageIds))
			.orderBy(...order);

		return rows.map(toPhotoEntry);
	}

	async function search(query: SearchViewQuery): Promise<ReadonlyArray<LocatedEntry<NodeSortKey>>> {
		const isMatch = nameContains(query.text);
		const isAfterCursor = query.after === null ? undefined : comesAfterByName(query.after);
		const isRecentEnough = query.modifiedSince === null ? undefined : gte(nodes.updatedAt, query.modifiedSince);
		const isOfSize = query.size === null ? undefined : sizeIn(query.size);
		const isInScope = scopeFilterOf(query.ownerId, query.scope);
		const order = [asc(nodes.kindOrder), asc(nodes.nameKey), asc(nodes.id)];
		const pageIds = database
			.select({ id: nodes.id })
			.from(nodes)
			.where(
				and(
					reachableBy(query.ownerId),
					isVisible,
					hasFolder,
					isMatch,
					isOfType(query.type),
					isRecentEnough,
					isOfSize,
					isInScope,
					isAfterCursor,
				),
			)
			.orderBy(...order)
			.limit(query.limit);
		const rows = await selectLocated(database)
			.where(isOnPage(pageIds))
			.orderBy(...order);

		return rows.map(toNameSortedEntry);
	}

	async function searchSimilarNames(
		ownerId: UserId,
		text: string,
		limit: number,
	): Promise<ReadonlyArray<LocatedEntry<null>>> {
		// How much of the name's closest stretch the typed text matches, by its letter triples. Folded by
		// the database, as `search_key` is.
		const closeness = sql<number>`word_similarity(archeion_unaccent(lower(${text})), ${nodes.searchKey})`;
		const order = [desc(closeness), asc(nodes.nameKey), asc(nodes.id)];
		const pageIds = database
			.select({ id: nodes.id })
			.from(nodes)
			.where(
				and(
					reachableBy(ownerId),
					isVisible,
					hasFolder,
					sql`${closeness} >= ${MIN_NAME_CLOSENESS}`,
					not(nameContains(text)),
				),
			)
			.orderBy(...order)
			.limit(limit);
		const rows = await selectLocated(database)
			.where(isOnPage(pageIds))
			.orderBy(...order);

		return rows.map(toUnsortedEntry);
	}

	async function searchContent(query: ContentSearchQuery): Promise<ReadonlyArray<ContentMatch>> {
		const terms = sql`websearch_to_tsquery('archeion_search', ${query.text})`;
		const isCurrentText = and(eq(fileContents.storageKey, nodes.storageKey), eq(fileContents.status, STATUS.ready));
		// Only the start of a long text is scanned for the snippet: the match itself is found in full.
		const scanned = withoutPageMarkers(sql`left(${fileContents.text}, ${SNIPPET_SCAN_CHARACTERS})`);
		const snippet = sql<string>`ts_headline('archeion_search', ${scanned}, ${terms}, ${HEADLINE_OPTIONS})`;
		const order = [desc(sql`ts_rank(${fileContents.search}, ${terms})`), asc(nodes.nameKey), asc(nodes.id)];
		const pageIds = database
			.select({ id: nodes.id })
			.from(fileContents)
			.innerJoin(nodes, eq(nodes.id, fileContents.nodeId))
			.where(
				and(
					ownedBy(query.ownerId, fileContents.ownerId),
					reachableBy(query.ownerId),
					isVisible,
					hasFolder,
					isCurrentText,
					sql`${fileContents.search} @@ ${terms}`,
					scopeFilterOf(query.ownerId, query.scope),
					isOfType(query.type),
					query.modifiedSince === null ? undefined : gte(nodes.updatedAt, query.modifiedSince),
					query.size === null ? undefined : sizeIn(query.size),
				),
			)
			.orderBy(...order)
			.limit(query.limit);
		const rows = await database
			.select({ ...locatedColumns, snippet })
			.from(fileContents)
			.innerJoin(nodes, eq(nodes.id, fileContents.nodeId))
			.innerJoin(location, eq(location.id, nodes.parentId))
			.where(and(isOnPage(pageIds), isCurrentText))
			.orderBy(...order);

		return rows.map(toContentMatch);
	}
}

// What a view holds, before its kind and its page: the list and its counts read the same rows.
function isInView(ownerId: UserId, view: TypedView): SQL | undefined {
	switch (view) {
		case TYPED_VIEW.starred:
			return and(reachableBy(ownerId), isVisible, hasFolder, isNotNull(nodes.starredAt));
		case TYPED_VIEW.recent:
			return and(reachableBy(ownerId), eq(nodes.kind, NODE_KIND.file), isVisible, hasFolder);
		case TYPED_VIEW.shared:
			return and(
				reachableBy(ownerId),
				isVisible,
				hasFolder,
				sql`exists (select 1 from ${shareLinks} where ${isActiveLinkOfNode})`,
			);
		default:
			return assertUnreachable(view);
	}
}

function isOfType(type: ItemType | null): SQL | undefined {
	return type === null ? undefined : itemTypeIs(type);
}

function toStarredEntry(row: LocatedRow & { readonly sortAt: InstantText }): LocatedEntry<TimeSortKey> {
	return toLocatedEntry(row, { at: row.sortAt, id: toNodeId(row.id) });
}

function scopeFilterOf(ownerId: UserId, scope: SearchArea): SQL | undefined {
	switch (scope.kind) {
		case SEARCH_SCOPE.everywhere:
			return undefined;
		case SEARCH_SCOPE.folder:
			return sql`${nodes.id} in (${subtreeIdsOf(ownerId, scope.folderId)})`;
		case SEARCH_SCOPE.shared:
			return sql`exists (select 1 from ${shareLinks} where ${isActiveLinkOfNode})`;
		case SEARCH_SCOPE.starred:
			return isNotNull(nodes.starredAt);
		default:
			return assertUnreachable(scope);
	}
}

function toContentMatch(row: LocatedRow & { readonly snippet: string }): ContentMatch {
	return { ...toLocatedEntry(row, null), snippet: splitHighlights(row.snippet) };
}

function toPhotoEntry(row: LocatedRow & { readonly takenAt: Date | null; readonly sortAt: InstantText }): PhotoEntry {
	return { ...toLocatedEntry(row, { at: row.sortAt, id: toNodeId(row.id) }), takenAt: row.takenAt };
}
