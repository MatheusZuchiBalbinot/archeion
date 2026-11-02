import { z } from 'zod';

import {
	API_PATHS,
	createdUploadLinkSchema,
	fillApiPath,
	publicUploadCompletedSchema,
	publicUploadLinkSchema,
	uploadLinkListSchema,
	uploadTicketSchema,
	type CreatedUploadLink,
	type CreateUploadLinkRequest,
	type PublicUploadLink,
	type PublicUploadStartRequest,
	type UploadTicket,
} from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from '@/api/client';

const noContentSchema = z.null();

export function listUploadLinks(folderId: string): Promise<ApiResult<z.infer<typeof uploadLinkListSchema>>> {
	return getJson(fillApiPath(API_PATHS.folderUploadLinks, { folderId }), uploadLinkListSchema);
}

export function createUploadLink(folderId: string, request: CreateUploadLinkRequest): Promise<ApiResult<CreatedUploadLink>> {
	const path = fillApiPath(API_PATHS.folderUploadLinks, { folderId });

	return requestJson({ method: 'POST', path, schema: createdUploadLinkSchema, body: request });
}

export function revokeUploadLink(linkId: string): Promise<ApiResult<null>> {
	return requestJson({ method: 'POST', path: fillApiPath(API_PATHS.uploadLinkRevoke, { linkId }), schema: noContentSchema });
}

// The calls of the public page: no session, the token in the path.
export function getPublicUploadLink(token: string): Promise<ApiResult<PublicUploadLink>> {
	return getJson(fillApiPath(API_PATHS.publicUploadLink, { token }), publicUploadLinkSchema);
}

export function startLinkUpload(token: string, request: PublicUploadStartRequest): Promise<ApiResult<UploadTicket>> {
	const path = fillApiPath(API_PATHS.publicUploadLinkUploads, { token });

	return requestJson({ method: 'POST', path, schema: uploadTicketSchema, body: request });
}

export function completeLinkUpload(token: string, uploadId: string): Promise<ApiResult<z.infer<typeof publicUploadCompletedSchema>>> {
	const path = fillApiPath(API_PATHS.publicUploadLinkComplete, { token, uploadId });

	return requestJson({ method: 'POST', path, schema: publicUploadCompletedSchema });
}
