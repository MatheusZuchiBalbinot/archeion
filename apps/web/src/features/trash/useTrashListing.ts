import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query';

import type { ItemType, TrashEntry, TrashPage, TrashSort } from '@archeion/shared';

import { shouldRetryQuery, throwingTransient } from '@/api/apiQuery';
import type { ApiResult } from '@/api/client';
import { listTrash, type TrashPageRequest } from '@/api/drive/trashApi';
import { QUERY_KEYS } from '@/api/queryKeys';

export type TrashListing =
	| { status: 'loading' }
	| { status: 'failed'; retry: () => void }
	| { status: 'ready'; entries: ReadonlyArray<TrashEntry>; hasMore: boolean; isLoadingMore: boolean; loadMore: () => void };

export type TrashFilters = {
	// Part of a name, or null for every name.
	readonly text: string | null;
	readonly type: ItemType | null;
	readonly sort: TrashSort;
};

// The filters narrow the trash on the server.
export function useTrashListing({ text, type, sort }: TrashFilters): TrashListing {
	const initialPageParam: string | null = null;

	function fetchPage({ pageParam }: { pageParam: string | null }): Promise<ApiResult<TrashPage>> {
		const request: TrashPageRequest = { cursor: pageParam, text, type, sort };

		return throwingTransient(listTrash(request));
	}

	const options = infiniteQueryOptions({
		queryKey: QUERY_KEYS.trashList(text, sort, type),
		queryFn: fetchPage,
		retry: shouldRetryQuery,
		initialPageParam,
		getNextPageParam: readNextCursor,
	});
	const query = useInfiniteQuery(options);

	if (query.data === undefined) {
		return query.isError ? { status: 'failed', retry: () => void query.refetch() } : { status: 'loading' };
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

function readNextCursor(lastPage: ApiResult<TrashPage>): string | undefined {
	if (!lastPage.ok) {
		return undefined;
	}

	return lastPage.data.nextCursor ?? undefined;
}
