import { z } from 'zod';

import {
	albumAccessSchema,
	albumLinkListSchema,
	API_PATHS,
	createdAlbumLinkSchema,
	fillApiPath,
	publicAlbumSchema,
	type AlbumAccess,
	type CreateAlbumLinkRequest,
	type CreatedAlbumLink,
	type PublicAlbum,
} from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from '@/api/client';

const noContentSchema = z.null();

export function listAlbumLinks(collectionId: string): Promise<ApiResult<z.infer<typeof albumLinkListSchema>>> {
	return getJson(fillApiPath(API_PATHS.collectionAlbumLinks, { collectionId }), albumLinkListSchema);
}

export function createAlbumLink(collectionId: string, request: CreateAlbumLinkRequest): Promise<ApiResult<CreatedAlbumLink>> {
	const path = fillApiPath(API_PATHS.collectionAlbumLinks, { collectionId });

	return requestJson({ method: 'POST', path, schema: createdAlbumLinkSchema, body: request });
}

export function revokeAlbumLink(linkId: string): Promise<ApiResult<null>> {
	return requestJson({ method: 'POST', path: fillApiPath(API_PATHS.albumLinkRevoke, { linkId }), schema: noContentSchema });
}

// What anyone with the link sees first: the album's name, and whether it asks for a password.
export function getPublicAlbum(token: string): Promise<ApiResult<PublicAlbum>> {
	return getJson(fillApiPath(API_PATHS.publicAlbum, { token }), publicAlbumSchema);
}

// Opening the album: counted by the API, with the password in the body when it asks for one.
export function openPublicAlbum(token: string, password: string | null): Promise<ApiResult<AlbumAccess>> {
	return requestJson({ method: 'POST', path: fillApiPath(API_PATHS.publicAlbumAccess, { token }), schema: albumAccessSchema, body: { password } });
}
