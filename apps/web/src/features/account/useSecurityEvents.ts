import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query';

import type { SecurityEventPage } from '@archeion/shared';

import { listSecurityEvents } from '@/api/account/sessionApi';
import { shouldRetryQuery, throwingTransient } from '@/api/apiQuery';
import type { ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';

export type SecurityEvents =
	| { status: 'loading' }
	| { status: 'failed'; retry: () => void }
	| { status: 'ready'; events: ReadonlyArray<SecurityEvent>; hasMore: boolean; isLoadingMore: boolean; loadMore: () => void };

type SecurityEvent = SecurityEventPage['items'][number];

export function useSecurityEvents(): SecurityEvents {
	const initialPageParam: string | null = null;
	const options = infiniteQueryOptions({
		queryKey: QUERY_KEYS.securityEvents,
		queryFn: ({ pageParam }) => throwingTransient(listSecurityEvents(pageParam)),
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
		events: pages.flatMap((page) => (page.ok ? page.data.items : [])),
		hasMore: query.hasNextPage,
		isLoadingMore: query.isFetchingNextPage,
		loadMore: () => void query.fetchNextPage(),
	};
}

function readNextCursor(lastPage: ApiResult<SecurityEventPage>): string | undefined {
	if (!lastPage.ok) {
		return undefined;
	}

	return lastPage.data.nextCursor ?? undefined;
}
