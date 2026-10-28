import { useQueryClient } from '@tanstack/react-query';

import type { CreateFolderRequest, FolderDto, UpdateNodeRequest } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { createFolder, updateNode } from '@/api/foldersApi';
import { QUERY_KEYS } from '@/api/queryKeys';

export type FolderMutations = {
	readonly create: (request: CreateFolderRequest) => Promise<ApiResult<FolderDto>>;
	readonly update: (folderId: string, request: UpdateNodeRequest) => Promise<ApiResult<FolderDto>>;
};

/**
 * Creating, renaming and moving folders. After a change every folder listing and path is
 * refetched: a move touches two folders and the paths of everything under it.
 */
export function useFolderMutations(): FolderMutations {
	const queryClient = useQueryClient();

	async function refreshAfter(result: ApiResult<FolderDto>): Promise<ApiResult<FolderDto>> {
		if (result.ok) {
			await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });
		}

		return result;
	}

	async function create(request: CreateFolderRequest): Promise<ApiResult<FolderDto>> {
		return refreshAfter(await createFolder(request));
	}

	async function update(folderId: string, request: UpdateNodeRequest): Promise<ApiResult<FolderDto>> {
		return refreshAfter(await updateNode(folderId, request));
	}

	return { create, update };
}
