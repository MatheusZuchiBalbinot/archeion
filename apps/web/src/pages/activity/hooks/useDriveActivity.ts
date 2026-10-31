import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query';

import type { DriveActivityPage, DriveEvent } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';
import { listDriveActivity } from '@/api/viewsApi';

export type DriveActivity =
	| { status: 'loading' }
	| { status: 'failed'; retry: () => void }
	| { status: 'ready'; events: ReadonlyArray<DriveEvent>; hasMore: boolean; isLoadingMore: boolean; loadMore: () => void };

/**
 * What happened in the drive, a server page at a time. Under the `folders` key: any change to the
 * drive adds its line.
 */
export function useDriveActivity(): DriveActivity {
	const initialPageParam: string | null = null;
	const options = infiniteQueryOptions({
		queryKey: QUERY_KEYS.driveActivity,
		queryFn: fetchPage,
		initialPageParam,
		getNextPageParam: readNextCursor,
	});
	const query = useInfiniteQuery(options);

	if (query.data === undefined) {
		return { status: 'loading' };
	}

	const pages = query.data.pages;
	const hasFailedPage = pages.some((page) => !page.ok);

	if (hasFailedPage) {
		return { status: 'failed', retry: () => void query.refetch() };
	}

	return {
		status: 'ready',
		events: pages.flatMap((page) => (page.ok ? page.data.items : [])),
		hasMore: query.hasNextPage,
		isLoadingMore: query.isFetchingNextPage,
		loadMore: () => void query.fetchNextPage(),
	};
}

function fetchPage({ pageParam }: { pageParam: string | null }): Promise<ApiResult<DriveActivityPage>> {
	return listDriveActivity(pageParam);
}

function readNextCursor(lastPage: ApiResult<DriveActivityPage>): string | undefined {
	if (!lastPage.ok) {
		return undefined;
	}

	return lastPage.data.nextCursor ?? undefined;
}
