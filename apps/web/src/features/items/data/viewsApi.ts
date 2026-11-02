import {
	API_PATHS,
	contentSearchResultSchema,
	driveActivityPageSchema,
	fillApiPath,
	locatedNodePageSchema,
	nodeActivitySchema,
	nodeDetailsSchema,
	nodeSchema,
	photoPageSchema,
	sharedSummarySchema,
	similarNamesSchema,
	storageInsightsSchema,
	type ActivityKind,
	type ContentSearchResult,
	type DriveActivityPage,
	type LocatedNodePage,
	type NodeActivity,
	type NodeDetails,
	type NodeDto,
	type PhotoPage,
	type SearchType,
	type SharedSummary as SharedSummaryDto,
	type SimilarNames,
	type SizeRange,
	type StorageInsights,
} from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from '@/api/client';

export type SearchFilters = {
	readonly type: SearchType | null;
	readonly modifiedSince: string | null;
	readonly size: SizeRange | null;
};

export function listStarred(cursor: string | null): Promise<ApiResult<LocatedNodePage>> {
	return getJson(API_PATHS.starred, locatedNodePageSchema, pageQuery(cursor));
}

export function listRecent(cursor: string | null, limit: number): Promise<ApiResult<LocatedNodePage>> {
	return getJson(API_PATHS.recent, locatedNodePageSchema, { ...pageQuery(cursor), limit: String(limit) });
}

export function listShared(cursor: string | null): Promise<ApiResult<LocatedNodePage>> {
	return getJson(API_PATHS.shared, locatedNodePageSchema, pageQuery(cursor));
}

export function getSharedSummary(): Promise<ApiResult<SharedSummaryDto>> {
	return getJson(API_PATHS.sharedSummary, sharedSummarySchema);
}

export function searchSimilarNames(text: string): Promise<ApiResult<SimilarNames>> {
	return getJson(API_PATHS.searchSimilar, similarNamesSchema, { q: text });
}

export function searchNodes(text: string, filters: SearchFilters, cursor: string | null): Promise<ApiResult<LocatedNodePage>> {
	const filterQuery = {
		...(filters.type === null ? {} : { type: filters.type }),
		...(filters.modifiedSince === null ? {} : { modifiedSince: filters.modifiedSince }),
		...(filters.size === null ? {} : { size: filters.size }),
	};

	return getJson(API_PATHS.search, locatedNodePageSchema, { ...pageQuery(cursor), ...filterQuery, q: text });
}

// PUT stars and DELETE unstars: repeating either changes nothing.
export function setStarred(nodeId: string, isStarred: boolean): Promise<ApiResult<NodeDto>> {
	const path = fillApiPath(API_PATHS.nodeStar, { nodeId });

	return requestJson({ method: isStarred ? 'PUT' : 'DELETE', path, schema: nodeSchema });
}

export function getNodeActivity(nodeId: string): Promise<ApiResult<NodeActivity>> {
	return getJson(fillApiPath(API_PATHS.nodeActivity, { nodeId }), nodeActivitySchema);
}

export function getNodeDetails(nodeId: string): Promise<ApiResult<NodeDetails>> {
	return getJson(fillApiPath(API_PATHS.nodeDetails, { nodeId }), nodeDetailsSchema);
}

export function searchContent(text: string): Promise<ApiResult<ContentSearchResult>> {
	return getJson(API_PATHS.searchContent, contentSearchResultSchema, { q: text });
}

export function listPhotos(cursor: string | null): Promise<ApiResult<PhotoPage>> {
	return getJson(API_PATHS.photos, photoPageSchema, pageQuery(cursor));
}

export function listDriveActivity(cursor: string | null, kind: ActivityKind | null): Promise<ApiResult<DriveActivityPage>> {
	const query = kind === null ? pageQuery(cursor) : { ...pageQuery(cursor), kind };

	return getJson(API_PATHS.activity, driveActivityPageSchema, query);
}

export function getStorageInsights(): Promise<ApiResult<StorageInsights>> {
	return getJson(API_PATHS.storageInsights, storageInsightsSchema);
}

function pageQuery(cursor: string | null): Readonly<Record<string, string>> {
	return cursor === null ? {} : { cursor };
}
