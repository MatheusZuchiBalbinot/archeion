import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query';

import type { FolderDto, FolderPage } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { listFolderChildren } from '@/api/foldersApi';
import { QUERY_KEYS } from '@/api/queryKeys';

export type FolderChildren =
	| { status: 'loading' }
	| { status: 'failed'; retry: () => void }
	| { status: 'ready'; folders: ReadonlyArray<FolderDto>; hasMore: boolean; isLoadingMore: boolean; loadMore: () => void };

/**
 * The subfolders, one server page at a time: the next page is fetched only when the person asks.
 */
export function useFolderChildren(folderId: string): FolderChildren {
	const initialPageParam: string | null = null;
	const queryKey = QUERY_KEYS.folderChildren(folderId);
	const options = infiniteQueryOptions({ queryKey, queryFn: fetchPage, initialPageParam, getNextPageParam: readNextCursor });
	const query = useInfiniteQuery(options);

	function fetchPage({ pageParam }: { pageParam: string | null }): Promise<ApiResult<FolderPage>> {
		return listFolderChildren(folderId, pageParam);
	}

	if (query.data === undefined) {
		return { status: 'loading' };
	}

	const pages = query.data.pages;
	const hasFailedPage = pages.some((page) => !page.ok);

	if (hasFailedPage) {
		return { status: 'failed', retry: () => void query.refetch() };
	}

	const folders = pages.flatMap((page) => (page.ok ? page.data.items : []));

	return {
		status: 'ready',
		folders,
		hasMore: query.hasNextPage,
		isLoadingMore: query.isFetchingNextPage,
		loadMore: () => void query.fetchNextPage(),
	};
}

function readNextCursor(lastPage: ApiResult<FolderPage>): string | undefined {
	if (!lastPage.ok) {
		return undefined;
	}

	return lastPage.data.nextCursor ?? undefined;
}
