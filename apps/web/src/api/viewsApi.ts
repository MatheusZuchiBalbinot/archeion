import { API_PATHS, fillApiPath, locatedNodePageSchema, nodeSchema, type LocatedNodePage, type NodeDto } from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from './client';

export function listStarred(cursor: string | null): Promise<ApiResult<LocatedNodePage>> {
	return getJson(API_PATHS.starred, locatedNodePageSchema, pageQuery(cursor));
}

export function listRecent(cursor: string | null, limit: number): Promise<ApiResult<LocatedNodePage>> {
	return getJson(API_PATHS.recent, locatedNodePageSchema, { ...pageQuery(cursor), limit: String(limit) });
}

export function listShared(cursor: string | null): Promise<ApiResult<LocatedNodePage>> {
	return getJson(API_PATHS.shared, locatedNodePageSchema, pageQuery(cursor));
}

export function searchNodes(text: string, cursor: string | null): Promise<ApiResult<LocatedNodePage>> {
	return getJson(API_PATHS.search, locatedNodePageSchema, { ...pageQuery(cursor), q: text });
}

// PUT stars and DELETE unstars: repeating either changes nothing.
export function setStarred(nodeId: string, isStarred: boolean): Promise<ApiResult<NodeDto>> {
	const path = fillApiPath(API_PATHS.nodeStar, { nodeId });

	return requestJson({ method: isStarred ? 'PUT' : 'DELETE', path, schema: nodeSchema });
}

function pageQuery(cursor: string | null): Readonly<Record<string, string>> {
	return cursor === null ? {} : { cursor };
}
