import { infiniteQueryOptions, useInfiniteQuery, type QueryKey } from '@tanstack/react-query';

import type { LocatedNode, LocatedNodePage } from '@archeion/shared';

import { shouldRetryQuery, throwingTransient } from '@/api/apiQuery';
import type { ApiResult } from '@/api/client';

import { fetchEveryPage } from './fetchEveryPage';

export type LocatedNodes =
	| { status: 'loading' }
	| { status: 'failed'; retry: () => void }
	| {
			status: 'ready';
			items: ReadonlyArray<LocatedNode>;
			hasMore: boolean;
			isLoadingMore: boolean;
			loadMore: () => void;
			// Every page to the end, for selecting the whole list: the ids of all its items.
			loadAll: () => Promise<ReadonlyArray<string>>;
	  };

export type LocatedNodesSource = {
	readonly queryKey: QueryKey;
	readonly fetchPage: (cursor: string | null) => Promise<ApiResult<LocatedNodePage>>;
};

/**
 * A view across folders (favorites, recent, shared, search), one server page at a time.
 */
export function useLocatedNodes(source: LocatedNodesSource): LocatedNodes {
	const initialPageParam: string | null = null;
	const options = infiniteQueryOptions({
		queryKey: source.queryKey,
		queryFn: fetchPage,
		retry: shouldRetryQuery,
		initialPageParam,
		getNextPageParam: readNextCursor,
	});
	const query = useInfiniteQuery(options);

	function fetchPage({ pageParam }: { pageParam: string | null }): Promise<ApiResult<LocatedNodePage>> {
		return throwingTransient(source.fetchPage(pageParam));
	}

	async function loadAll(): Promise<ReadonlyArray<string>> {
		const pages = await fetchEveryPage(query);

		return pages.flatMap((page) => (page.ok ? page.data.items.map((item) => item.node.id) : []));
	}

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
		items: pages.flatMap((page) => (page.ok ? page.data.items : [])),
		hasMore: query.hasNextPage,
		isLoadingMore: query.isFetchingNextPage,
		loadMore: () => void query.fetchNextPage(),
		loadAll,
	};
}

function readNextCursor(lastPage: ApiResult<LocatedNodePage>): string | undefined {
	if (!lastPage.ok) {
		return undefined;
	}

	return lastPage.data.nextCursor ?? undefined;
}
