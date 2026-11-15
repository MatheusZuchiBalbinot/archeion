import { z } from 'zod';

import {
	API_PATHS,
	createdUploadLinkSchema,
	fillPath,
	publicUploadCompletedSchema,
	publicUploadLinkSchema,
	uploadLinkDetailsSchema,
	uploadLinkListSchema,
	uploadTicketSchema,
	type CreatedUploadLink,
	type CreateUploadLinkRequest,
	type NodeId,
	type PublicUploadCompleted,
	type PublicUploadLink,
	type PublicUploadStartRequest,
	type UploadLinkDetails,
	type UploadLinkId,
	type UploadLinkList,
	type UploadTicket,
} from '@archeion/shared';

import { apiQuery, type ApiQuery } from '@/api/apiQuery';
import { getJson, requestJson, type ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';

export function uploadLinksQuery(folderId: NodeId): ApiQuery<UploadLinkList> {
	return apiQuery(QUERY_KEYS.uploadLinks(folderId), () => listUploadLinks(folderId));
}

export function publicUploadLinkQuery(token: string): ApiQuery<PublicUploadLink> {
	return apiQuery(QUERY_KEYS.publicUploadLink(token), () => getPublicUploadLink(token));
}

const noContentSchema = z.null();

export function listUploadLinks(folderId: NodeId): Promise<ApiResult<UploadLinkList>> {
	return getJson(fillPath(API_PATHS.folderUploadLinks, { folderId }), uploadLinkListSchema);
}

export function createUploadLink(folderId: NodeId, request: CreateUploadLinkRequest): Promise<ApiResult<CreatedUploadLink>> {
	const path = fillPath(API_PATHS.folderUploadLinks, { folderId });

	return requestJson({ method: 'POST', path, schema: createdUploadLinkSchema, body: request });
}

export function revokeUploadLink(linkId: UploadLinkId): Promise<ApiResult<null>> {
	return requestJson({ method: 'POST', path: fillPath(API_PATHS.uploadLinkRevoke, { linkId }), schema: noContentSchema });
}

export function startLinkUpload(token: string, request: PublicUploadStartRequest): Promise<ApiResult<UploadTicket>> {
	const path = fillPath(API_PATHS.publicUploadLinkUploads, { token });

	return requestJson({ method: 'POST', path, schema: uploadTicketSchema, body: request });
}

export function completeLinkUpload(token: string, uploadId: string): Promise<ApiResult<PublicUploadCompleted>> {
	const path = fillPath(API_PATHS.publicUploadLinkComplete, { token, uploadId });

	return requestJson({ method: 'POST', path, schema: publicUploadCompletedSchema });
}

// A canceled upload, or one whose file never reached the storage, gives its name and slot back at once.
export function discardLinkUpload(token: string, uploadId: string): Promise<ApiResult<null>> {
	return requestJson({ method: 'DELETE', path: fillPath(API_PATHS.publicUploadLinkUpload, { token, uploadId }), schema: noContentSchema });
}

// Where a link behind a password sends the files, for the right password.
export function unlockUploadLink(token: string, password: string): Promise<ApiResult<UploadLinkDetails>> {
	const path = fillPath(API_PATHS.publicUploadLinkUnlock, { token });

	return requestJson({ method: 'POST', path, schema: uploadLinkDetailsSchema, body: { password } });
}

// The calls of the public page: no session, the token in the path.
function getPublicUploadLink(token: string): Promise<ApiResult<PublicUploadLink>> {
	return getJson(fillPath(API_PATHS.publicUploadLink, { token }), publicUploadLinkSchema);
}
