import { infiniteQueryOptions, useInfiniteQuery, type InfiniteData, type Query } from '@tanstack/react-query';

import type { NodeDto, NodeId, NodePage } from '@archeion/shared';

import { shouldRetryQuery, throwingTransient } from '@/api/apiQuery';
import type { ApiResult } from '@/api/client';
import { listFolderChildren } from '@/api/drive/foldersApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import type { ChildrenFilter } from '@/domain/folders/childrenFilter';
import type { ChildrenOrder } from '@/domain/folders/childrenOrder';

import { fetchEveryPage } from './fetchEveryPage';

export type FolderChildren =
	| { status: 'loading' }
	| { status: 'failed'; retry: () => void }
	| {
			status: 'ready';
			nodes: ReadonlyArray<NodeDto>;
			// By folder id, over every page loaded.
			childCounts: ReadonlyMap<string, number>;
			hasMore: boolean;
			isLoadingMore: boolean;
			loadMore: () => void;
			// Every page to the end, for selecting the whole folder: the ids of all its items.
			loadAll: () => Promise<ReadonlyArray<string>>;
			// The previous order's or filter's items, shown until the new ones arrive.
			isStale: boolean;
	  };

type ChildrenData = InfiniteData<ApiResult<NodePage>, string | null>;

type ChildrenKey = ReturnType<typeof QUERY_KEYS.folderChildren>;

/**
 * The subfolders and files, one server page at a time: the next page is fetched only when the person asks.
 */
export function useFolderChildren(folderId: NodeId, order: ChildrenOrder, filter: ChildrenFilter): FolderChildren {
	const initialPageParam: string | null = null;
	const queryKey = QUERY_KEYS.folderChildren(folderId, order, filter);
	const options = infiniteQueryOptions({
		queryKey,
		queryFn: fetchPage,
		retry: shouldRetryQuery,
		initialPageParam,
		getNextPageParam: readNextCursor,
		placeholderData: keepSameFolder,
	});
	const query = useInfiniteQuery(options);

	// A new order or filter of the same folder keeps the current list on screen until its first page arrives,
	// instead of a blank "Loading"; another folder (the move dialog walking the tree) starts empty.
	function keepSameFolder(
		previous: ChildrenData | undefined,
		previousQuery: Query<ChildrenData, Error, ChildrenData, ChildrenKey> | undefined,
	): ChildrenData | undefined {
		return previousQuery?.queryKey[1] === folderId ? previous : undefined;
	}

	function fetchPage({ pageParam }: { pageParam: string | null }): Promise<ApiResult<NodePage>> {
		return throwingTransient(listFolderChildren(folderId, order, filter, pageParam));
	}

	async function loadAll(): Promise<ReadonlyArray<string>> {
		const pages = await fetchEveryPage(query);

		return pages.flatMap((page) => (page.ok ? page.data.items.map((item) => item.id) : []));
	}

	if (query.data === undefined) {
		return query.isError ? { status: 'failed', retry: () => void query.refetch() } : { status: 'loading' };
	}

	const pages = query.data.pages;
	const hasFailedPage = pages.some((page) => !page.ok);

	if (hasFailedPage) {
		return { status: 'failed', retry: () => void query.refetch() };
	}

	const nodes = pages.flatMap((page) => (page.ok ? page.data.items : []));
	const childCounts = new Map(pages.flatMap((page) => (page.ok ? Object.entries(page.data.childCounts) : [])));

	return {
		status: 'ready',
		nodes,
		childCounts,
		hasMore: query.hasNextPage,
		isLoadingMore: query.isFetchingNextPage,
		loadMore: () => void query.fetchNextPage(),
		loadAll,
		isStale: query.isPlaceholderData,
	};
}

function readNextCursor(lastPage: ApiResult<NodePage>): string | undefined {
	if (!lastPage.ok) {
		return undefined;
	}

	return lastPage.data.nextCursor ?? undefined;
}
