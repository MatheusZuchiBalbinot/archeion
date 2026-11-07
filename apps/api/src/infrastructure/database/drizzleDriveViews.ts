import { and, asc, desc, eq, exists, gte, isNotNull, not, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';

import { IMAGE_TYPE_PREFIX, type SharedSummary, type UserId } from '@archeion/shared';

import type { NodeSortKey } from '../../application/nodes/nodeRepository';
import type { LocatedEntry, TimeSortKey, ViewQuery } from '../../application/shared/located';
import type { InstantText } from '../../application/shared/opaqueCursor';
import type { ContentMatch, ContentScope, ContentSearchQuery, DriveViews, PhotoEntry, SearchViewQuery } from '../../application/views/driveViews';
import { SEARCH_SCOPE } from '../../constants/archeion';
import { HIGHLIGHT_START, HIGHLIGHT_STOP, splitHighlights } from '../../domain/search/highlight';
import { assertUnreachable } from '../../lib/assertUnreachable';
import { isVisible, notTrashedIn, ownedBy, reachableBy, reachableIn } from './access';
import type { Database } from './database';
import { isActiveShareLink } from './drizzleShareLinkRepository';
import {
	comesAfterByName,
	comesBefore,
	instantText,
	isActiveLinkOfNode,
	locatedColumns,
	location,
	selectLocated,
	toLocatedEntry,
	toNameSortedEntry,
	toUnsortedEntry,
	type LocatedRow,
} from './locatedRows';
import { itemTypeIs, nameContains, sizeIn } from './nodeFilters';
import { toNodeId } from './rowMapping';
import { fileContents, nodes, shareLinks } from './schema';

// From here a name is close enough to what was typed to be offered: two letters swapped or a
// missing accent pass (about 0.45 and 0.55), an unrelated word does not (0.1 to 0.2).
const MIN_NAME_CLOSENESS = 0.4;

// A couple of short fragments around the matches, marked so the API can split them safely.
const HEADLINE_OPTIONS = `StartSel=${HIGHLIGHT_START}, StopSel=${HIGHLIGHT_STOP}, MaxWords=22, MinWords=8, MaxFragments=2, FragmentDelimiter=" … "`;
const SNIPPET_SCAN_CHARACTERS = 200_000;

const sharedSummaryRowSchema = z.object({ items: z.coerce.number(), expiring_soon: z.coerce.number() });

export function createDriveViews(database: Database): DriveViews {
	return { listStarred, listRecentFiles, listShared, summarizeShared, listPhotos, search, searchSimilarNames, searchContent };

	async function listStarred(query: ViewQuery<TimeSortKey>): Promise<ReadonlyArray<LocatedEntry<TimeSortKey>>> {
		const isAfterCursor = query.after === null ? undefined : comesBefore(nodes.starredAt, query.after);
		const rows = await database
			.select({ ...locatedColumns, sortAt: instantText(nodes.starredAt) })
			.from(nodes)
			.innerJoin(location, eq(location.id, nodes.parentId))
			.where(and(reachableBy(query.ownerId), isVisible, isNotNull(nodes.starredAt), isAfterCursor))
			.orderBy(desc(nodes.starredAt), desc(nodes.id))
			.limit(query.limit);

		return rows.map(toStarredEntry);
	}

	async function listRecentFiles(query: ViewQuery<TimeSortKey>): Promise<ReadonlyArray<LocatedEntry<TimeSortKey>>> {
		const isAfterCursor = query.after === null ? undefined : comesBefore(nodes.updatedAt, query.after);
		const rows = await database
			.select({ ...locatedColumns, sortAt: instantText(nodes.updatedAt) })
			.from(nodes)
			.innerJoin(location, eq(location.id, nodes.parentId))
			.where(and(reachableBy(query.ownerId), eq(nodes.kind, 'file'), isVisible, isAfterCursor))
			.orderBy(desc(nodes.updatedAt), desc(nodes.id))
			.limit(query.limit);

		return rows.map((row) => toLocatedEntry(row, { at: row.sortAt, id: toNodeId(row.id) }));
	}

	async function listShared(query: ViewQuery<NodeSortKey>): Promise<ReadonlyArray<LocatedEntry<NodeSortKey>>> {
		const hasActiveLink = exists(database.select({ id: shareLinks.id }).from(shareLinks).where(isActiveLinkOfNode));
		const isAfterCursor = query.after === null ? undefined : comesAfterByName(query.after);
		const rows = await selectLocated(database)
			.where(and(reachableBy(query.ownerId), isVisible, hasActiveLink, isAfterCursor))
			.orderBy(asc(nodes.kindOrder), asc(nodes.nameKey), asc(nodes.id))
			.limit(query.limit);

		return rows.map(toNameSortedEntry);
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
		const rows = await database
			.select({ ...locatedColumns, takenAt: fileContents.takenAt, sortAt: instantText(shownAt) })
			.from(nodes)
			.innerJoin(location, eq(location.id, nodes.parentId))
			.leftJoin(fileContents, isCurrentContent)
			.where(
				and(reachableBy(query.ownerId), eq(nodes.kind, 'file'), isVisible, sql`${nodes.contentType} like ${IMAGE_TYPE_PREFIX + '%'}`, isAfterCursor),
			)
			.orderBy(desc(shownAt), desc(nodes.id))
			.limit(query.limit);

		return rows.map(toPhotoEntry);
	}

	async function search(query: SearchViewQuery): Promise<ReadonlyArray<LocatedEntry<NodeSortKey>>> {
		const isMatch = nameContains(query.text);
		const isAfterCursor = query.after === null ? undefined : comesAfterByName(query.after);
		const isOfType = query.type === null ? undefined : itemTypeIs(query.type);
		const isRecentEnough = query.modifiedSince === null ? undefined : gte(nodes.updatedAt, query.modifiedSince);
		const isOfSize = query.size === null ? undefined : sizeIn(query.size);
		const rows = await selectLocated(database)
			.where(and(reachableBy(query.ownerId), isVisible, isMatch, isOfType, isRecentEnough, isOfSize, isAfterCursor))
			.orderBy(asc(nodes.kindOrder), asc(nodes.nameKey), asc(nodes.id))
			.limit(query.limit);

		return rows.map(toNameSortedEntry);
	}

	async function searchSimilarNames(ownerId: UserId, text: string, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>> {
		// How much of the name's closest stretch the typed text matches, by its letter triples. Folded by
		// the database, as `name_key` is.
		const closeness = sql<number>`word_similarity(lower(${text}), ${nodes.nameKey})`;
		const rows = await selectLocated(database)
			.where(and(reachableBy(ownerId), isVisible, sql`${closeness} >= ${MIN_NAME_CLOSENESS}`, not(nameContains(text))))
			.orderBy(desc(closeness), asc(nodes.nameKey), asc(nodes.id))
			.limit(limit);

		return rows.map(toUnsortedEntry);
	}

	async function searchContent(query: ContentSearchQuery): Promise<ReadonlyArray<ContentMatch>> {
		const terms = sql`websearch_to_tsquery('simple', ${query.text})`;
		const isCurrentText = and(eq(fileContents.storageKey, nodes.storageKey), eq(fileContents.status, 'ready'));
		// Only the start of a long text is scanned for the snippet: the match itself is found in full.
		const snippet = sql<string>`ts_headline('simple', left(${fileContents.text}, ${SNIPPET_SCAN_CHARACTERS}), ${terms}, ${HEADLINE_OPTIONS})`;
		const rows = await database
			.select({ ...locatedColumns, snippet })
			.from(fileContents)
			.innerJoin(nodes, eq(nodes.id, fileContents.nodeId))
			.innerJoin(location, eq(location.id, nodes.parentId))
			.where(
				and(
					ownedBy(query.ownerId, fileContents.ownerId),
					reachableBy(query.ownerId),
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
}

function toStarredEntry(row: LocatedRow & { readonly sortAt: InstantText }): LocatedEntry<TimeSortKey> {
	return toLocatedEntry(row, { at: row.sortAt, id: toNodeId(row.id) });
}

function scopeFilterOf(query: ContentSearchQuery): SQL | undefined {
	const { scope } = query;

	switch (scope.kind) {
		case SEARCH_SCOPE.everywhere:
			return undefined;
		case SEARCH_SCOPE.folder:
			return sql`${nodes.id} in (${subtreeOf(query.ownerId, scope)})`;
		case SEARCH_SCOPE.shared:
			return sql`exists (select 1 from ${shareLinks} where ${isActiveLinkOfNode})`;
		case SEARCH_SCOPE.starred:
			return isNotNull(nodes.starredAt);
		default:
			return assertUnreachable(scope);
	}
}

// The folder and everything under it, outside the trash.
function subtreeOf(ownerId: UserId, scope: Extract<ContentScope, { kind: 'folder' }>): SQL {
	return sql`
		with recursive subtree as (
			select id from nodes where id = ${scope.folderId} and ${reachableIn('nodes', ownerId)} and ${notTrashedIn('nodes')}
			union all
			select child.id from nodes child join subtree on child.parent_id = subtree.id where ${notTrashedIn('child')}
		)
		select id from subtree
	`;
}

function toContentMatch(row: LocatedRow & { readonly snippet: string }): ContentMatch {
	return { ...toLocatedEntry(row, null), snippet: splitHighlights(row.snippet) };
}

function toPhotoEntry(row: LocatedRow & { readonly takenAt: Date | null; readonly sortAt: InstantText }): PhotoEntry {
	return { ...toLocatedEntry(row, { at: row.sortAt, id: toNodeId(row.id) }), takenAt: row.takenAt };
}
