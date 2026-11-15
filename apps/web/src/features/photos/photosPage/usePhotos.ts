import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query';

import type { PhotoDto, PhotoPage } from '@archeion/shared';

import { shouldRetryQuery, throwingTransient } from '@/api/apiQuery';
import type { ApiResult } from '@/api/client';
import { listPhotos } from '@/api/drive/viewsApi';
import { QUERY_KEYS } from '@/api/queryKeys';

export type Photos =
	| { status: 'loading' }
	| { status: 'failed'; retry: () => void }
	| { status: 'ready'; photos: ReadonlyArray<PhotoDto>; hasMore: boolean; isLoadingMore: boolean; loadMore: () => void };

/**
 * The person's images, newest first by the date taken, a server page at a time. Under the
 * `folders` key: an upload or a move shows here too.
 */
export function usePhotos(): Photos {
	const initialPageParam: string | null = null;
	const options = infiniteQueryOptions({
		queryKey: QUERY_KEYS.photos,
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

	return {
		status: 'ready',
		photos: pages.flatMap((page) => (page.ok ? page.data.items : [])),
		hasMore: query.hasNextPage,
		isLoadingMore: query.isFetchingNextPage,
		loadMore: () => void query.fetchNextPage(),
	};
}

function fetchPage({ pageParam }: { pageParam: string | null }): Promise<ApiResult<PhotoPage>> {
	return throwingTransient(listPhotos(pageParam));
}

function readNextCursor(lastPage: ApiResult<PhotoPage>): string | undefined {
	return lastPage.ok ? (lastPage.data.nextCursor ?? undefined) : undefined;
}
