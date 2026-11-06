import { z } from 'zod';

import {
	API_PATHS,
	collectionListSchema,
	collectionSchema,
	fillPath,
	locatedNodePageSchema,
	type CollectionDto,
	type CollectionId,
	type CollectionList,
	type CollectionMoveRequest,
	type CollectionRequest,
	type LocatedNodePage,
	type NodeId,
} from '@archeion/shared';

import { apiQuery } from '@/api/apiQuery';
import { getJson, requestJson, type ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';

export const collectionsQuery = apiQuery(QUERY_KEYS.collections, listCollections);

const noContentSchema = z.null();

export function listCollections(): Promise<ApiResult<CollectionList>> {
	return getJson(API_PATHS.collections, collectionListSchema);
}

export function createCollection(request: CollectionRequest): Promise<ApiResult<CollectionDto>> {
	return requestJson({ method: 'POST', path: API_PATHS.collections, schema: collectionSchema, body: request });
}

// The name and the description together: a missing description clears it.
// A collection of a folder's files as they are now, named after it.
export function collectFolder(folderId: NodeId): Promise<ApiResult<CollectionDto>> {
	return requestJson({ method: 'POST', path: fillPath(API_PATHS.folderCollection, { folderId }), schema: collectionSchema });
}

export function updateCollection(collectionId: CollectionId, request: CollectionRequest): Promise<ApiResult<CollectionDto>> {
	const path = fillPath(API_PATHS.collection, { collectionId });

	return requestJson({ method: 'PATCH', path, schema: collectionSchema, body: request });
}

// One place up or down in the person's order.
export function moveInCollection(
	collectionId: CollectionId,
	nodeId: NodeId,
	direction: CollectionMoveRequest['direction'],
): Promise<ApiResult<CollectionDto>> {
	const path = fillPath(API_PATHS.collectionItemMove, { collectionId, nodeId });

	return requestJson({ method: 'POST', path, schema: collectionSchema, body: { direction } });
}

// An image of the collection as its album's cover, or null for none.
export function setCollectionCover(collectionId: CollectionId, nodeId: NodeId | null): Promise<ApiResult<CollectionDto>> {
	return requestJson({ method: 'PUT', path: fillPath(API_PATHS.collectionCover, { collectionId }), schema: collectionSchema, body: { nodeId } });
}

// The collection only: its items stay where they are.
export function deleteCollection(collectionId: CollectionId): Promise<ApiResult<null>> {
	return requestJson({ method: 'DELETE', path: fillPath(API_PATHS.collection, { collectionId }), schema: noContentSchema });
}

export function listCollectionItems(collectionId: CollectionId, cursor: string | null): Promise<ApiResult<LocatedNodePage>> {
	const path = fillPath(API_PATHS.collectionItems, { collectionId });

	return getJson(path, locatedNodePageSchema, { cursor });
}

// PUT and DELETE: putting an item in twice, or taking it out twice, changes nothing.
export function addToCollection(collectionId: CollectionId, nodeId: NodeId): Promise<ApiResult<CollectionDto>> {
	return requestJson({ method: 'PUT', path: fillPath(API_PATHS.collectionItem, { collectionId, nodeId }), schema: collectionSchema });
}

export function removeFromCollection(collectionId: CollectionId, nodeId: NodeId): Promise<ApiResult<CollectionDto>> {
	return requestJson({ method: 'DELETE', path: fillPath(API_PATHS.collectionItem, { collectionId, nodeId }), schema: collectionSchema });
}
