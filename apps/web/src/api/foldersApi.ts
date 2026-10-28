import {
	API_PATHS,
	fillApiPath,
	folderPathSchema,
	folderSchema,
	nodePageSchema,
	nodeSchema,
	type CreateFolderRequest,
	type FolderDto,
	type FolderPath,
	type NodeDto,
	type NodePage,
	type UpdateNodeRequest,
} from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from './client';

export function listFolderChildren(folderId: string, cursor: string | null): Promise<ApiResult<NodePage>> {
	const path = fillApiPath(API_PATHS.folderChildren, { folderId });
	const query = cursor === null ? undefined : { cursor };

	return getJson(path, nodePageSchema, query);
}

export function getFolderPath(folderId: string): Promise<ApiResult<FolderPath>> {
	const path = fillApiPath(API_PATHS.folderPath, { folderId });

	return getJson(path, folderPathSchema);
}

export function createFolder(request: CreateFolderRequest): Promise<ApiResult<FolderDto>> {
	return requestJson({ method: 'POST', path: API_PATHS.folders, schema: folderSchema, body: request });
}

// Renames and/or moves a folder or a file.
export function updateNode(nodeId: string, request: UpdateNodeRequest): Promise<ApiResult<NodeDto>> {
	const path = fillApiPath(API_PATHS.node, { nodeId });

	return requestJson({ method: 'PATCH', path, schema: nodeSchema, body: request });
}
