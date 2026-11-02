import {
	API_PATHS,
	fillApiPath,
	folderPathSchema,
	folderSchema,
	nodePageSchema,
	nodeSchema,
	rewindPlanSchema,
	rewindResultSchema,
	type CreateFolderRequest,
	type FolderColor,
	type FolderDto,
	type FolderPath,
	type NodeDto,
	type NodePage,
	type RewindPlan,
	type RewindResult,
	type UpdateNodeRequest,
} from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from '@/api/client';
import type { ChildrenFilter } from '@/domain/folders/childrenFilter';
import type { ChildrenOrder } from '@/domain/folders/childrenOrder';

export function listFolderChildren(
	folderId: string,
	order: ChildrenOrder,
	filter: ChildrenFilter,
	cursor: string | null,
): Promise<ApiResult<NodePage>> {
	const path = fillApiPath(API_PATHS.folderChildren, { folderId });
	const query = {
		sort: order.field,
		direction: order.direction,
		...(filter.text === null ? {} : { q: filter.text }),
		...(filter.type === null ? {} : { type: filter.type }),
		...(cursor === null ? {} : { cursor }),
	};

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

export function setFolderColor(folderId: string, color: FolderColor | null): Promise<ApiResult<FolderDto>> {
	const path = fillApiPath(API_PATHS.folderColor, { folderId });

	return requestJson({ method: 'PUT', path, schema: folderSchema, body: { color } });
}

// What going back to a moment would change in the folder and below it, changing nothing.
export function getRewindPlan(folderId: string, at: string): Promise<ApiResult<RewindPlan>> {
	return getJson(fillApiPath(API_PATHS.folderRewind, { folderId }), rewindPlanSchema, { at });
}

export function applyRewind(folderId: string, at: string): Promise<ApiResult<RewindResult>> {
	return requestJson({ method: 'POST', path: fillApiPath(API_PATHS.folderRewind, { folderId }), schema: rewindResultSchema, body: { at } });
}
