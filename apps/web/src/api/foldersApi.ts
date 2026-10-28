import {
	API_PATHS,
	fillApiPath,
	folderPageSchema,
	folderPathSchema,
	folderSchema,
	type CreateFolderRequest,
	type FolderDto,
	type FolderPage,
	type FolderPath,
	type UpdateNodeRequest,
} from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from './client';

export function listFolderChildren(folderId: string, cursor: string | null): Promise<ApiResult<FolderPage>> {
	const path = fillApiPath(API_PATHS.folderChildren, { folderId });
	const query = cursor === null ? undefined : { cursor };

	return getJson(path, folderPageSchema, query);
}

export function getFolderPath(folderId: string): Promise<ApiResult<FolderPath>> {
	const path = fillApiPath(API_PATHS.folderPath, { folderId });

	return getJson(path, folderPathSchema);
}

export function createFolder(request: CreateFolderRequest): Promise<ApiResult<FolderDto>> {
	return requestJson({ method: 'POST', path: API_PATHS.folders, schema: folderSchema, body: request });
}

export function updateNode(nodeId: string, request: UpdateNodeRequest): Promise<ApiResult<FolderDto>> {
	const path = fillApiPath(API_PATHS.node, { nodeId });

	return requestJson({ method: 'PATCH', path, schema: folderSchema, body: request });
}
