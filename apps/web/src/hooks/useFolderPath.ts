import { useQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';

import type { FolderDto, FolderPath, NodePage } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { getFolderPath } from '@/api/foldersApi';
import { QUERY_KEYS } from '@/api/queryKeys';

export type FolderPathState =
	| { status: 'loading' }
	// From the root down to the folder itself, so `folder` is the last item.
	| { status: 'ready'; items: ReadonlyArray<FolderDto>; folder: FolderDto }
	| { status: 'notFound' }
	| { status: 'failed'; retry: () => void };

type ChildrenData = InfiniteData<ApiResult<NodePage>>;

export function useFolderPath(folderId: string): FolderPathState {
	const queryClient = useQueryClient();
	const query = useQuery({
		queryKey: QUERY_KEYS.folderPath(folderId),
		queryFn: () => getFolderPath(folderId),
		// A folder opened from a list or the tree is already known, and so is its parent's path: the
		// title and the path show at once, while the request confirms them, instead of a "Loading"
		// title that flickers on every step down.
		placeholderData: () => pathFromCache(queryClient, folderId),
	});

	return toFolderPathState(query.data, () => void query.refetch());
}

function toFolderPathState(result: ApiResult<FolderPath> | undefined, retry: () => void): FolderPathState {
	if (result === undefined) {
		return { status: 'loading' };
	}

	if (!result.ok) {
		return result.error === 'not_found' ? { status: 'notFound' } : { status: 'failed', retry };
	}

	const folder = result.data.items.at(-1);

	if (folder === undefined) {
		return { status: 'notFound' };
	}

	return { status: 'ready', items: result.data.items, folder };
}

// The parent's cached path with the folder at its end, when both are in the cache.
function pathFromCache(queryClient: QueryClient, folderId: string): ApiResult<FolderPath> | undefined {
	const folder = findCachedFolder(queryClient, folderId);

	if (folder === undefined || folder.parentId === null) {
		return undefined;
	}

	const parentPath = queryClient.getQueryData<ApiResult<FolderPath>>(QUERY_KEYS.folderPath(folder.parentId));

	if (parentPath === undefined || !parentPath.ok) {
		return undefined;
	}

	return { ok: true, data: { items: [...parentPath.data.items, folder] } };
}

// The folder as some cached listing of its parent has it (the open folder's, the tree's).
function findCachedFolder(queryClient: QueryClient, folderId: string): FolderDto | undefined {
	const cached = queryClient.getQueriesData<unknown>({ queryKey: QUERY_KEYS.folders });

	for (const [, data] of cached) {
		if (!isChildrenData(data)) {
			continue;
		}

		const nodes = data.pages.flatMap((page) => (page.ok ? page.data.items : []));
		const folder = nodes.find((node): node is FolderDto => node.kind === 'folder' && node.id === folderId);

		if (folder !== undefined) {
			return folder;
		}
	}

	return undefined;
}

// The `folders` key also holds paths and the usage; only listings come in pages.
function isChildrenData(data: unknown): data is ChildrenData {
	return typeof data === 'object' && data !== null && 'pages' in data && Array.isArray(data.pages);
}
