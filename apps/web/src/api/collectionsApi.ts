import { z } from 'zod';

import {
	API_PATHS,
	collectionListSchema,
	collectionSchema,
	fillApiPath,
	locatedNodePageSchema,
	type CollectionDto,
	type CollectionList,
	type CollectionMoveRequest,
	type CollectionRequest,
	type LocatedNodePage,
} from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from '@/api/client';

const noContentSchema = z.null();

export function listCollections(): Promise<ApiResult<CollectionList>> {
	return getJson(API_PATHS.collections, collectionListSchema);
}

export function createCollection(request: CollectionRequest): Promise<ApiResult<CollectionDto>> {
	return requestJson({ method: 'POST', path: API_PATHS.collections, schema: collectionSchema, body: request });
}

// The name and the description together: a missing description clears it.
// A collection of a folder's files as they are now, named after it.
export function collectFolder(folderId: string): Promise<ApiResult<CollectionDto>> {
	return requestJson({ method: 'POST', path: fillApiPath(API_PATHS.folderCollection, { folderId }), schema: collectionSchema });
}

export function updateCollection(collectionId: string, request: CollectionRequest): Promise<ApiResult<CollectionDto>> {
	const path = fillApiPath(API_PATHS.collection, { collectionId });

	return requestJson({ method: 'PATCH', path, schema: collectionSchema, body: request });
}

// One place up or down in the person's order.
export function moveInCollection(
	collectionId: string,
	nodeId: string,
	direction: CollectionMoveRequest['direction'],
): Promise<ApiResult<CollectionDto>> {
	const path = fillApiPath(API_PATHS.collectionItemMove, { collectionId, nodeId });

	return requestJson({ method: 'POST', path, schema: collectionSchema, body: { direction } });
}

// An image of the collection as its album's cover, or null for none.
export function setCollectionCover(collectionId: string, nodeId: string | null): Promise<ApiResult<CollectionDto>> {
	return requestJson({ method: 'PUT', path: fillApiPath(API_PATHS.collectionCover, { collectionId }), schema: collectionSchema, body: { nodeId } });
}

// The collection only: its items stay where they are.
export function deleteCollection(collectionId: string): Promise<ApiResult<null>> {
	return requestJson({ method: 'DELETE', path: fillApiPath(API_PATHS.collection, { collectionId }), schema: noContentSchema });
}

export function listCollectionItems(collectionId: string, cursor: string | null): Promise<ApiResult<LocatedNodePage>> {
	const path = fillApiPath(API_PATHS.collectionItems, { collectionId });

	return getJson(path, locatedNodePageSchema, cursor === null ? {} : { cursor });
}

// PUT and DELETE: putting an item in twice, or taking it out twice, changes nothing.
export function addToCollection(collectionId: string, nodeId: string): Promise<ApiResult<CollectionDto>> {
	return requestJson({ method: 'PUT', path: fillApiPath(API_PATHS.collectionItem, { collectionId, nodeId }), schema: collectionSchema });
}

export function removeFromCollection(collectionId: string, nodeId: string): Promise<ApiResult<CollectionDto>> {
	return requestJson({ method: 'DELETE', path: fillApiPath(API_PATHS.collectionItem, { collectionId, nodeId }), schema: collectionSchema });
}
