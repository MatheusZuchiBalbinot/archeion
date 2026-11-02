import { z } from 'zod';

import {
	API_PATHS,
	createdShareLinkSchema,
	fillApiPath,
	publicShareSchema,
	shareAccessSchema,
	shareLinkListSchema,
	type CreatedShareLink,
	type CreateShareLinkRequest,
	type PublicShare,
	type ShareAccess,
} from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from '@/api/client';

// Revoking answers 204 with no body, read back as null.
const noContentSchema = z.null();

export function createShareLink(fileId: string, request: CreateShareLinkRequest): Promise<ApiResult<CreatedShareLink>> {
	const path = fillApiPath(API_PATHS.fileShareLinks, { fileId });

	return requestJson({ method: 'POST', path, schema: createdShareLinkSchema, body: request });
}

export function listShareLinks(fileId: string): Promise<ApiResult<z.infer<typeof shareLinkListSchema>>> {
	const path = fillApiPath(API_PATHS.fileShareLinks, { fileId });

	return getJson(path, shareLinkListSchema);
}

export function revokeShareLink(linkId: string): Promise<ApiResult<null>> {
	const path = fillApiPath(API_PATHS.shareLinkRevoke, { linkId });

	return requestJson({ method: 'POST', path, schema: noContentSchema });
}

export function getPublicShare(token: string): Promise<ApiResult<PublicShare>> {
	const path = fillApiPath(API_PATHS.publicShare, { token });

	return getJson(path, publicShareSchema);
}

/**
 * Opens a shared file: counts an access and returns a download link of a few minutes. The
 * password goes in the body, never in the address.
 */
export function requestShareAccess(token: string, password: string | null): Promise<ApiResult<ShareAccess>> {
	const path = fillApiPath(API_PATHS.publicShareAccess, { token });

	return requestJson({ method: 'POST', path, schema: shareAccessSchema, body: { password } });
}
