import { z } from 'zod';

import {
	API_PATHS,
	collectionListSchema,
	collectionSchema,
	fillApiPath,
	locatedNodePageSchema,
	type CollectionDto,
	type CollectionList,
	type LocatedNodePage,
} from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from './client';

const noContentSchema = z.null();

export function listCollections(): Promise<ApiResult<CollectionList>> {
	return getJson(API_PATHS.collections, collectionListSchema);
}

export function createCollection(name: string): Promise<ApiResult<CollectionDto>> {
	return requestJson({ method: 'POST', path: API_PATHS.collections, schema: collectionSchema, body: { name } });
}

export function renameCollection(collectionId: string, name: string): Promise<ApiResult<CollectionDto>> {
	const path = fillApiPath(API_PATHS.collection, { collectionId });

	return requestJson({ method: 'PATCH', path, schema: collectionSchema, body: { name } });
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
