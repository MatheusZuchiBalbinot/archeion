import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query';

import type { TrashEntry, TrashPage } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';
import { listTrash } from '@/features/items/data/trashApi';

export type TrashListing =
	| { status: 'loading' }
	| { status: 'failed'; retry: () => void }
	| { status: 'ready'; entries: ReadonlyArray<TrashEntry>; hasMore: boolean; isLoadingMore: boolean; loadMore: () => void };

// `text`, part of a name, narrows the trash on the server; null lists it all.
export function useTrashListing(text: string | null): TrashListing {
	const initialPageParam: string | null = null;

	function fetchPage({ pageParam }: { pageParam: string | null }): Promise<ApiResult<TrashPage>> {
		return listTrash(pageParam, text);
	}

	const options = infiniteQueryOptions({
		queryKey: QUERY_KEYS.trashList(text),
		queryFn: fetchPage,
		initialPageParam,
		getNextPageParam: readNextCursor,
	});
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

function readNextCursor(lastPage: ApiResult<TrashPage>): string | undefined {
	if (!lastPage.ok) {
		return undefined;
	}

	return lastPage.data.nextCursor ?? undefined;
}
