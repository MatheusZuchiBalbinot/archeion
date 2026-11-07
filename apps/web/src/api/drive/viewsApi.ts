import {
	API_PATHS,
	contentSearchResultSchema,
	driveActivityPageSchema,
	fillPath,
	locatedNodePageSchema,
	nodeActivitySchema,
	nodeDetailsSchema,
	nodeSchema,
	photoPageSchema,
	sharedSummarySchema,
	similarNamesSchema,
	storageInsightsSchema,
	type ActivityFilter,
	type ContentSearchResult,
	type DriveActivityPage,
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
	type StorageInsights,
} from '@archeion/shared';

import { apiQuery, type ApiQuery } from '@/api/apiQuery';
import { getJson, requestJson, type ApiResult, type QueryParams } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';
import type { ActivityScope } from '@/domain/activity/activityScope';

export function nodeActivityQuery(nodeId: NodeId): ApiQuery<NodeActivity> {
	return apiQuery(QUERY_KEYS.activity(nodeId), () => getNodeActivity(nodeId));
}

export function nodeDetailsQuery(nodeId: NodeId): ApiQuery<NodeDetails> {
	return apiQuery(QUERY_KEYS.nodeDetails(nodeId), () => getNodeDetails(nodeId));
}

// The first page of the recent files, as many as asked.
export function recentQuery(limit: number): ApiQuery<LocatedNodePage> {
	return apiQuery(QUERY_KEYS.recent(limit), () => listRecent(null, limit));
}

export function similarNamesQuery(text: string): ApiQuery<SimilarNames> {
	return apiQuery(QUERY_KEYS.similarNames(text), () => searchSimilarNames(text));
}

export function contentSearchQuery(text: string): ApiQuery<ContentSearchResult> {
	return apiQuery(QUERY_KEYS.contentSearch(text), () => searchContent(text));
}

export const sharedSummaryQuery = apiQuery(QUERY_KEYS.sharedSummary, getSharedSummary);

export const storageInsightsQuery = apiQuery(QUERY_KEYS.storage, getStorageInsights);

export type SearchFilters = {
	readonly type: SearchType | null;
	readonly modifiedSince: string | null;
	readonly size: SizeRange | null;
};

export function listStarred(cursor: string | null): Promise<ApiResult<LocatedNodePage>> {
	return getJson(API_PATHS.starred, locatedNodePageSchema, { cursor });
}

export function listRecent(cursor: string | null, limit: number): Promise<ApiResult<LocatedNodePage>> {
	return getJson(API_PATHS.recent, locatedNodePageSchema, { cursor, limit: String(limit) });
}

export function listShared(cursor: string | null): Promise<ApiResult<LocatedNodePage>> {
	return getJson(API_PATHS.shared, locatedNodePageSchema, { cursor });
}

export function searchSimilarNames(text: string): Promise<ApiResult<SimilarNames>> {
	return getJson(API_PATHS.searchSimilar, similarNamesSchema, { q: text });
}

function getSharedSummary(): Promise<ApiResult<SharedSummaryDto>> {
	return getJson(API_PATHS.sharedSummary, sharedSummarySchema);
}

const FOLDERS_ONLY: SearchFilters = { type: 'folder', modifiedSince: null, size: null };

// The folders whose name matches, for the pickers that only lead to a folder.
export function folderSearchQuery(text: string): ApiQuery<LocatedNodePage> {
	const key = QUERY_KEYS.search(text, { type: FOLDERS_ONLY.type, modified: null, size: null });

	return apiQuery(key, () => searchNodes(text, FOLDERS_ONLY, null));
}

export function searchNodes(text: string, filters: SearchFilters, cursor: string | null): Promise<ApiResult<LocatedNodePage>> {
	const query: QueryParams = { cursor, type: filters.type, modifiedSince: filters.modifiedSince, size: filters.size, q: text };

	return getJson(API_PATHS.search, locatedNodePageSchema, query);
}

// PUT stars and DELETE unstars: repeating either changes nothing.
export function setStarred(nodeId: NodeId, isStarred: boolean): Promise<ApiResult<NodeDto>> {
	const path = fillPath(API_PATHS.nodeStar, { nodeId });

	return requestJson({ method: isStarred ? 'PUT' : 'DELETE', path, schema: nodeSchema });
}

export function getNodeDetails(nodeId: NodeId): Promise<ApiResult<NodeDetails>> {
	return getJson(fillPath(API_PATHS.nodeDetails, { nodeId }), nodeDetailsSchema);
}

export function searchContent(text: string): Promise<ApiResult<ContentSearchResult>> {
	return getJson(API_PATHS.searchContent, contentSearchResultSchema, { q: text });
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

function getNodeActivity(nodeId: NodeId): Promise<ApiResult<NodeActivity>> {
	return getJson(fillPath(API_PATHS.nodeActivity, { nodeId }), nodeActivitySchema);
}
