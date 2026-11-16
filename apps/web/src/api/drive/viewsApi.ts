import {
	API_PATHS,
	contentSearchResultSchema,
	driveActivityPageSchema,
	fillPath,
	itemTypeCountsSchema,
	locatedNodePageSchema,
	MS_PER_SECOND,
	nodeActivitySchema,
	nodeDetailsSchema,
	nodeSchema,
	photoPageSchema,
	SEARCH_SCOPE,
	sharedSummarySchema,
	similarNamesSchema,
	starredNodesResponseSchema,
	storageInsightsSchema,
	type ActivityFilter,
	type ContentSearchResult,
	type DriveActivityPage,
	type ItemType,
	type ItemTypeCounts,
	type LocatedNodePage,
	type NodeActivity,
	type NodeDetails,
	type NodeDto,
	type NodeId,
	type PhotoPage,
	type SearchType,
	type SharedSummary as SharedSummaryDto,
	type SimilarNames,
	type SizeRange,
	type StarNodesRequest,
	type StarredNodesResponse,
	type StorageInsights,
} from '@archeion/shared';

import { apiQuery, type ApiQuery } from '@/api/apiQuery';
import { getJson, requestJson, type ApiResult, type QueryParams } from '@/api/client';
import { QUERY_KEYS, type SearchKeyFilters } from '@/api/queryKeys';
import type { ActivityScope } from '@/domain/activity/activityScope';

// The reads of the whole drive refresh when trash, restore, move or a copy changes what they count;
// any other change (an upload, a save) shows in them within this long.
const DRIVE_WIDE_STALE_MS = 120 * MS_PER_SECOND;

// The views across folders that a kind of item narrows, with a count of each kind.
export type TypedView = 'starred' | 'recent' | 'shared';

export function nodeActivityQuery(nodeId: NodeId): ApiQuery<NodeActivity> {
	return apiQuery(QUERY_KEYS.activity(nodeId), () => getNodeActivity(nodeId));
}

export function nodeDetailsQuery(nodeId: NodeId): ApiQuery<NodeDetails> {
	return { ...apiQuery(QUERY_KEYS.nodeDetails(nodeId), () => getNodeDetails(nodeId)), staleTime: DRIVE_WIDE_STALE_MS };
}

// The first page of the recent files, as many as asked.
export function recentQuery(limit: number): ApiQuery<LocatedNodePage> {
	return apiQuery(QUERY_KEYS.recent(limit), () => listRecent({ cursor: null, limit, type: null }));
}

const TYPES_PATHS: Readonly<Record<TypedView, string>> = {
	starred: API_PATHS.starredTypes,
	recent: API_PATHS.recentTypes,
	shared: API_PATHS.sharedTypes,
};

// A search inside files with the filters of the search by name: the key holds them as the address
// does, and `filters` reads them when the request leaves, so "last 7 days" ends then.
export type ContentSearchRequest = {
	readonly text: string;
	readonly keyFilters: SearchKeyFilters;
	readonly filters: () => SearchFilters;
};

export function viewTypesQuery(view: TypedView): ApiQuery<ItemTypeCounts> {
	return apiQuery(QUERY_KEYS.viewTypes(view), () => getJson(TYPES_PATHS[view], itemTypeCountsSchema));
}

export function similarNamesQuery(text: string): ApiQuery<SimilarNames> {
	return apiQuery(QUERY_KEYS.similarNames(text), () => searchSimilarNames(text));
}

export function contentSearchQuery({ text, keyFilters, filters }: ContentSearchRequest): ApiQuery<ContentSearchResult> {
	return apiQuery(QUERY_KEYS.contentSearch(text, keyFilters), () => searchContent(text, filters()));
}

// The place as a query key and an address keep it: null for everywhere.
export function placeKeyOf(place: SearchPlace): string | null {
	if (place.scope === SEARCH_SCOPE.folder) {
		return `${place.scope}:${place.folderId}`;
	}

	return place.scope === SEARCH_SCOPE.everywhere ? null : place.scope;
}

export const sharedSummaryQuery = apiQuery(QUERY_KEYS.sharedSummary, getSharedSummary);

export const storageInsightsQuery = { ...apiQuery(QUERY_KEYS.storage, getStorageInsights), staleTime: DRIVE_WIDE_STALE_MS };

// Where a search looks: everywhere, a folder with everything under it, the shared files, the favorites.
export type SearchPlace =
	| { readonly scope: 'everywhere' }
	| { readonly scope: 'folder'; readonly folderId: NodeId }
	| { readonly scope: 'shared' }
	| { readonly scope: 'starred' };

export type SearchFilters = {
	readonly type: SearchType | null;
	readonly modifiedSince: string | null;
	readonly size: SizeRange | null;
	readonly place: SearchPlace;
};

export type ViewPageRequest = {
	readonly cursor: string | null;
	readonly limit: number;
	// Folders or files of one kind only; null for every item.
	readonly type: ItemType | null;
};

export function listStarred(request: ViewPageRequest): Promise<ApiResult<LocatedNodePage>> {
	return getJson(API_PATHS.starred, locatedNodePageSchema, viewPageParamsOf(request));
}

export function listRecent(request: ViewPageRequest): Promise<ApiResult<LocatedNodePage>> {
	return getJson(API_PATHS.recent, locatedNodePageSchema, viewPageParamsOf(request));
}

export function listShared(request: ViewPageRequest): Promise<ApiResult<LocatedNodePage>> {
	return getJson(API_PATHS.shared, locatedNodePageSchema, viewPageParamsOf(request));
}

export function searchSimilarNames(text: string): Promise<ApiResult<SimilarNames>> {
	return getJson(API_PATHS.searchSimilar, similarNamesSchema, { q: text });
}

function getSharedSummary(): Promise<ApiResult<SharedSummaryDto>> {
	return getJson(API_PATHS.sharedSummary, sharedSummarySchema);
}

const EVERYWHERE: SearchPlace = { scope: 'everywhere' };
const FOLDERS_ONLY: SearchFilters = { type: 'folder', modifiedSince: null, size: null, place: EVERYWHERE };

// The folders whose name matches, for the pickers that only lead to a folder.
export function folderSearchQuery(text: string): ApiQuery<LocatedNodePage> {
	const key = QUERY_KEYS.search(text, { type: FOLDERS_ONLY.type, modified: null, size: null, place: null });

	return apiQuery(key, () => searchNodes(text, FOLDERS_ONLY, null));
}

const ANY_TYPE: SearchFilters = { type: null, modifiedSince: null, size: null, place: EVERYWHERE };

// Folders and files whose name matches, for the palette.
export function nameSearchQuery(text: string): ApiQuery<LocatedNodePage> {
	const key = QUERY_KEYS.search(text, { type: null, modified: null, size: null, place: null });

	return apiQuery(key, () => searchNodes(text, ANY_TYPE, null));
}

export function searchNodes(text: string, filters: SearchFilters, cursor: string | null): Promise<ApiResult<LocatedNodePage>> {
	const query: QueryParams = {
		cursor,
		type: filters.type,
		modifiedSince: filters.modifiedSince,
		size: filters.size,
		q: text,
		...placeParamsOf(filters.place),
	};

	return getJson(API_PATHS.search, locatedNodePageSchema, query);
}

// PUT stars and DELETE unstars: repeating either changes nothing.
export function setStarred(nodeId: NodeId, isStarred: boolean): Promise<ApiResult<NodeDto>> {
	const path = fillPath(API_PATHS.nodeStar, { nodeId });

	return requestJson({ method: isStarred ? 'PUT' : 'DELETE', path, schema: nodeSchema });
}

// Several at once, all or none.
export function setManyStarred(request: StarNodesRequest): Promise<ApiResult<StarredNodesResponse>> {
	return requestJson({ method: 'POST', path: API_PATHS.nodesStar, schema: starredNodesResponseSchema, body: request });
}

export function getNodeDetails(nodeId: NodeId): Promise<ApiResult<NodeDetails>> {
	return getJson(fillPath(API_PATHS.nodeDetails, { nodeId }), nodeDetailsSchema);
}

export function searchContent(text: string, filters: SearchFilters): Promise<ApiResult<ContentSearchResult>> {
	const query: QueryParams = {
		q: text,
		type: filters.type,
		modifiedSince: filters.modifiedSince,
		size: filters.size,
		...placeParamsOf(filters.place),
	};

	return getJson(API_PATHS.searchContent, contentSearchResultSchema, query);
}

export function listPhotos(cursor: string | null): Promise<ApiResult<PhotoPage>> {
	return getJson(API_PATHS.photos, photoPageSchema, { cursor });
}

export function listDriveActivity(
	cursor: string | null,
	kind: ActivityFilter | null,
	scope: ActivityScope | null,
): Promise<ApiResult<DriveActivityPage>> {
	const query: QueryParams = { cursor, kind, ...scope };

	return getJson(API_PATHS.activity, driveActivityPageSchema, query);
}

export function getStorageInsights(): Promise<ApiResult<StorageInsights>> {
	return getJson(API_PATHS.storageInsights, storageInsightsSchema);
}

function viewPageParamsOf({ cursor, limit, type }: ViewPageRequest): QueryParams {
	return { cursor, limit: String(limit), type };
}

// Everywhere is the API's default, left out of the address.
function placeParamsOf(place: SearchPlace): QueryParams {
	if (place.scope === SEARCH_SCOPE.folder) {
		return { scope: place.scope, folderId: place.folderId };
	}

	return place.scope === SEARCH_SCOPE.everywhere ? {} : { scope: place.scope };
}

function getNodeActivity(nodeId: NodeId): Promise<ApiResult<NodeActivity>> {
	return getJson(fillPath(API_PATHS.nodeActivity, { nodeId }), nodeActivitySchema);
}
