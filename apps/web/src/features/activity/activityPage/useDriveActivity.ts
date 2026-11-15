import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query';

import type { ActivityFilter, DriveActivityPage, DriveEvent } from '@archeion/shared';

import { shouldRetryQuery, throwingTransient } from '@/api/apiQuery';
import type { ApiResult } from '@/api/client';
import { listDriveActivity } from '@/api/drive/viewsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import type { ActivityScope } from '@/domain/activity/activityScope';

export type DriveActivity =
	| { status: 'loading' }
	| { status: 'failed'; retry: () => void }
	| { status: 'ready'; events: ReadonlyArray<DriveEvent>; hasMore: boolean; isLoadingMore: boolean; loadMore: () => void };

/**
 * What happened in the drive, a server page at a time, of one kind or of all. Under the `folders`
 * key: any change to the drive adds its line.
 */
export function useDriveActivity(kind: ActivityFilter | null, scope: ActivityScope | null): DriveActivity {
	const initialPageParam: string | null = null;
	const options = infiniteQueryOptions({
		queryKey: QUERY_KEYS.driveActivity(kind, scope),
		queryFn: ({ pageParam }) => throwingTransient(listDriveActivity(pageParam, kind, scope)),
		retry: shouldRetryQuery,
		initialPageParam,
		getNextPageParam: readNextCursor,
	});
	const query = useInfiniteQuery(options);

	if (query.data === undefined) {
		return query.isError ? { status: 'failed', retry: () => void query.refetch() } : { status: 'loading' };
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

function readNextCursor(lastPage: ApiResult<DriveActivityPage>): string | undefined {
	if (!lastPage.ok) {
		return undefined;
	}

	return lastPage.data.nextCursor ?? undefined;
}
