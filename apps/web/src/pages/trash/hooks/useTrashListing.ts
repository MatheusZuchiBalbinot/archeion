import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query';

import type { TrashEntry, TrashPage } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';
import { listTrash } from '@/api/trashApi';

export type TrashListing =
	| { status: 'loading' }
	| { status: 'failed'; retry: () => void }
	| { status: 'ready'; entries: ReadonlyArray<TrashEntry>; hasMore: boolean; isLoadingMore: boolean; loadMore: () => void };

export function useTrashListing(): TrashListing {
	const initialPageParam: string | null = null;
	const options = infiniteQueryOptions({ queryKey: QUERY_KEYS.trash, queryFn: fetchPage, initialPageParam, getNextPageParam: readNextCursor });
	const query = useInfiniteQuery(options);

	if (query.data === undefined) {
		return { status: 'loading' };
	}

	const pages = query.data.pages;

	if (pages.some((page) => !page.ok)) {
		return { status: 'failed', retry: () => void query.refetch() };
	}

	const entries = pages.flatMap((page) => (page.ok ? page.data.items : []));

	return {
		status: 'ready',
		entries,
		hasMore: query.hasNextPage,
		isLoadingMore: query.isFetchingNextPage,
		loadMore: () => void query.fetchNextPage(),
	};
}

function fetchPage({ pageParam }: { pageParam: string | null }): Promise<ApiResult<TrashPage>> {
	return listTrash(pageParam);
}

function readNextCursor(lastPage: ApiResult<TrashPage>): string | undefined {
	if (!lastPage.ok) {
		return undefined;
	}

	return lastPage.data.nextCursor ?? undefined;
}
