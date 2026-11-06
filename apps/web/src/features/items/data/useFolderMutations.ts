import { useQueryClient } from '@tanstack/react-query';

import type { CreateFolderRequest, FolderDto, NodeDto, NodeId, UpdateNodeRequest } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { createFolder, updateNode } from '@/api/drive/foldersApi';
import { QUERY_KEYS } from '@/api/queryKeys';

export type FolderMutations = {
	readonly create: (request: CreateFolderRequest) => Promise<ApiResult<FolderDto>>;
	readonly update: (nodeId: NodeId, request: UpdateNodeRequest) => Promise<ApiResult<NodeDto>>;
};

/**
 * Creating folders, and renaming and moving folders and files. After a change every folder listing and path is
 * refetched: a move touches two folders and the paths of everything under it.
 */
export function useFolderMutations(): FolderMutations {
	const queryClient = useQueryClient();

	async function refreshAfter<T>(result: ApiResult<T>): Promise<ApiResult<T>> {
		if (result.ok) {
			await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });
		}

		return result;
	}

	async function create(request: CreateFolderRequest): Promise<ApiResult<FolderDto>> {
		return refreshAfter(await createFolder(request));
	}

	async function update(nodeId: NodeId, request: UpdateNodeRequest): Promise<ApiResult<NodeDto>> {
		return refreshAfter(await updateNode(nodeId, request));
	}

	return { create, update };
}
