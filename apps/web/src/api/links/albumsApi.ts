import { z } from 'zod';

import {
	albumAccessSchema,
	albumLinkListSchema,
	API_PATHS,
	createdAlbumLinkSchema,
	fillPath,
	publicAlbumSchema,
	type AlbumAccess,
	type AlbumLinkId,
	type AlbumLinkList,
	type CollectionId,
	type CreateAlbumLinkRequest,
	type CreatedAlbumLink,
	type PublicAlbum,
} from '@archeion/shared';

import { apiQuery, type ApiQuery } from '@/api/apiQuery';
import { getJson, requestJson, type ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';

export function albumLinksQuery(collectionId: CollectionId): ApiQuery<AlbumLinkList> {
	return apiQuery(QUERY_KEYS.albumLinks(collectionId), () => listAlbumLinks(collectionId));
}

export function publicAlbumQuery(token: string): ApiQuery<PublicAlbum> {
	return apiQuery(QUERY_KEYS.publicAlbum(token), () => getPublicAlbum(token));
}

const noContentSchema = z.null();

export function listAlbumLinks(collectionId: CollectionId): Promise<ApiResult<AlbumLinkList>> {
	return getJson(fillPath(API_PATHS.collectionAlbumLinks, { collectionId }), albumLinkListSchema);
}

export function createAlbumLink(collectionId: CollectionId, request: CreateAlbumLinkRequest): Promise<ApiResult<CreatedAlbumLink>> {
	const path = fillPath(API_PATHS.collectionAlbumLinks, { collectionId });

	return requestJson({ method: 'POST', path, schema: createdAlbumLinkSchema, body: request });
}

export function revokeAlbumLink(linkId: AlbumLinkId): Promise<ApiResult<null>> {
	return requestJson({ method: 'POST', path: fillPath(API_PATHS.albumLinkRevoke, { linkId }), schema: noContentSchema });
}

// What anyone with the link sees first: the album's name, and whether it asks for a password.
export function getPublicAlbum(token: string): Promise<ApiResult<PublicAlbum>> {
	return getJson(fillPath(API_PATHS.publicAlbum, { token }), publicAlbumSchema);
}

// Opening the album: counted by the API, with the password in the body when it asks for one.
export function openPublicAlbum(token: string, password: string | null): Promise<ApiResult<AlbumAccess>> {
	return requestJson({ method: 'POST', path: fillPath(API_PATHS.publicAlbumAccess, { token }), schema: albumAccessSchema, body: { password } });
}
