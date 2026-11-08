import { z } from 'zod';

import {
	API_PATHS,
	createdShareLinkSchema,
	fillPath,
	publicShareSchema,
	shareAccessSchema,
	shareDetailsSchema,
	shareLinkListSchema,
	shareLinkSchema,
	type CreatedShareLink,
	type CreateShareLinkRequest,
	type NodeId,
	type PublicShare,
	type ShareAccess,
	type ShareDetails,
	type ShareLinkDto,
	type ShareLinkId,
	type ShareLinkList,
} from '@archeion/shared';

import { apiQuery, type ApiQuery } from '@/api/apiQuery';
import { getJson, requestJson, type ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';

// A file's working links: the details panel and the share dialog read the same cache entry.
export function shareLinksQuery(fileId: NodeId): ApiQuery<ShareLinkList> {
	return apiQuery(QUERY_KEYS.shareLinks(fileId), () => listShareLinks(fileId));
}

export function publicShareQuery(token: string): ApiQuery<PublicShare> {
	return apiQuery(QUERY_KEYS.publicShare(token), () => getPublicShare(token));
}

// Revoking answers 204 with no body, read back as null.
const noContentSchema = z.null();

export function createShareLink(fileId: NodeId, request: CreateShareLinkRequest): Promise<ApiResult<CreatedShareLink>> {
	const path = fillPath(API_PATHS.fileShareLinks, { fileId });

	return requestJson({ method: 'POST', path, schema: createdShareLinkSchema, body: request });
}

export function listShareLinks(fileId: NodeId): Promise<ApiResult<ShareLinkList>> {
	const path = fillPath(API_PATHS.fileShareLinks, { fileId });

	return getJson(path, shareLinkListSchema);
}

export function revokeShareLink(linkId: ShareLinkId): Promise<ApiResult<null>> {
	const path = fillPath(API_PATHS.shareLinkRevoke, { linkId });

	return requestJson({ method: 'POST', path, schema: noContentSchema });
}

// More time for a working link, at the same address.
export function extendShareLink(linkId: ShareLinkId, expiresInSeconds: number): Promise<ApiResult<ShareLinkDto>> {
	const path = fillPath(API_PATHS.shareLinkExtend, { linkId });

	return requestJson({ method: 'POST', path, schema: shareLinkSchema, body: { expiresInSeconds } });
}

/**
 * Opens a shared file: counts an access and returns a download link of a few minutes. The
 * password goes in the body, never in the address.
 */
export function requestShareAccess(token: string, password: string | null): Promise<ApiResult<ShareAccess>> {
	const path = fillPath(API_PATHS.publicShareAccess, { token });

	return requestJson({ method: 'POST', path, schema: shareAccessSchema, body: { password } });
}

/**
 * What a link behind a password holds, for the right password. Nothing is counted: opening the file
 * is `requestShareAccess`.
 */
export function unlockPublicShare(token: string, password: string): Promise<ApiResult<ShareDetails>> {
	const path = fillPath(API_PATHS.publicShareUnlock, { token });

	return requestJson({ method: 'POST', path, schema: shareDetailsSchema, body: { password } });
}

function getPublicShare(token: string): Promise<ApiResult<PublicShare>> {
	const path = fillPath(API_PATHS.publicShare, { token });

	return getJson(path, publicShareSchema);
}
