import { z } from 'zod';

import {
	API_PATHS,
	createdFolderLinkSchema,
	fillPath,
	folderBrowseSchema,
	folderLinkDownloadSchema,
	folderLinkListSchema,
	publicFolderSchema,
	type CreatedFolderLink,
	type CreateFolderLinkRequest,
	type FolderBrowse,
	type FolderBrowseRequest,
	type FolderLinkDownload,
	type FolderLinkId,
	type FolderLinkList,
	type NodeId,
	type PublicFolder,
} from '@archeion/shared';

import { apiQuery, type ApiQuery } from '@/api/apiQuery';
import { getJson, requestJson, type ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';

export function folderLinksQuery(folderId: NodeId): ApiQuery<FolderLinkList> {
	return apiQuery(QUERY_KEYS.folderLinks(folderId), () => listFolderLinks(folderId));
}

export function publicFolderLinkQuery(token: string): ApiQuery<PublicFolder> {
	return apiQuery(QUERY_KEYS.publicFolderLink(token), () => getPublicFolderLink(token));
}

const noContentSchema = z.null();

export function createFolderLink(
	folderId: NodeId,
	request: CreateFolderLinkRequest,
): Promise<ApiResult<CreatedFolderLink>> {
	const path = fillPath(API_PATHS.folderFolderLinks, { folderId });

	return requestJson({ method: 'POST', path, schema: createdFolderLinkSchema, body: request });
}

export function revokeFolderLink(linkId: FolderLinkId): Promise<ApiResult<null>> {
	return requestJson({
		method: 'POST',
		path: fillPath(API_PATHS.folderLinkRevoke, { linkId }),
		schema: noContentSchema,
	});
}

// A page at a time, with the password every request carries.
export function browseFolderLink(token: string, request: FolderBrowseRequest): Promise<ApiResult<FolderBrowse>> {
	const path = fillPath(API_PATHS.publicFolderLinkBrowse, { token });

	return requestJson({ method: 'POST', path, schema: folderBrowseSchema, body: request });
}

export function downloadFromFolderLink(
	token: string,
	fileId: NodeId,
	password: string | null,
): Promise<ApiResult<FolderLinkDownload>> {
	const path = fillPath(API_PATHS.publicFolderLinkDownload, { token });

	return requestJson({ method: 'POST', path, schema: folderLinkDownloadSchema, body: { password, fileId } });
}

function listFolderLinks(folderId: NodeId): Promise<ApiResult<FolderLinkList>> {
	return getJson(fillPath(API_PATHS.folderFolderLinks, { folderId }), folderLinkListSchema);
}

function getPublicFolderLink(token: string): Promise<ApiResult<PublicFolder>> {
	return getJson(fillPath(API_PATHS.publicFolderLink, { token }), publicFolderSchema);
}
