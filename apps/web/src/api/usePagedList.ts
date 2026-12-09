import { infiniteQueryOptions, useInfiniteQuery, type InfiniteData, type QueryKey } from '@tanstack/react-query';

import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';

import { shouldRetryQuery, throwingTransient } from './apiQuery';
import type { ApiFailure, ApiResult } from './client';
import { fetchEveryPage } from './fetchEveryPage';

export type CursorPage = { readonly items: ReadonlyArray<unknown>; readonly nextCursor: string | null };

export type ItemOf<TPage extends CursorPage> = TPage['items'][number];

export type PagedListSource<TPage extends CursorPage> = {
	readonly queryKey: QueryKey;
	readonly fetchPage: (cursor: string | null) => Promise<ApiResult<TPage>>;
	// Whether the list of `previousKey` stays on screen, marked stale, until this key's first page arrives.
	readonly keepsPrevious?: (previousKey: QueryKey) => boolean;
};

export type PagedList<TPage extends CursorPage> =
	| { status: 'loading' }
	// `refusal` is the API's answer to a page; null when the API could not be reached, after the tries.
	| { status: 'failed'; refusal: ApiErrorCode | null; retry: () => void }
	| {
			status: 'ready';
			items: ReadonlyArray<ItemOf<TPage>>;
			pages: ReadonlyArray<TPage>;
			hasMore: boolean;
			isLoadingMore: boolean;
			isStale: boolean;
			loadMore: () => void;
			// Every page to the end, for selecting the whole list.
			loadAll: () => Promise<ReadonlyArray<ItemOf<TPage>>>;
	  };

type PagedData<TPage> = InfiniteData<ApiResult<TPage>, string | null>;

/** A list read a server page at a time: the next page is fetched only when asked for. */
export function usePagedList<TPage extends CursorPage>(source: PagedListSource<TPage>): PagedList<TPage> {
	const initialPageParam: string | null = null;
	const options = infiniteQueryOptions({
		queryKey: source.queryKey,
		queryFn: fetchPage,
		retry: shouldRetryQuery,
		initialPageParam,
		getNextPageParam: nextCursorOf,
		placeholderData: keepPrevious,
	});
	const query = useInfiniteQuery(options);

	function fetchPage({ pageParam }: { pageParam: string | null }): Promise<ApiResult<TPage>> {
		return throwingTransient(source.fetchPage(pageParam));
	}

	function keepPrevious(
		previous: PagedData<TPage> | undefined,
		previousQuery: { readonly queryKey: QueryKey } | undefined,
	): PagedData<TPage> | undefined {
		const isKept = previousQuery !== undefined && source.keepsPrevious?.(previousQuery.queryKey) === true;

		return isKept ? previous : undefined;
	}

	function retry(): void {
		void query.refetch();
	}

	async function loadAll(): Promise<ReadonlyArray<ItemOf<TPage>>> {
		const pages = await fetchEveryPage(query);

		return pages.flatMap(itemsOf);
	}

	if (query.data === undefined) {
		return query.isError ? { status: 'failed', refusal: null, retry } : { status: 'loading' };
	}

	const results = query.data.pages;
	const refused = results.find(isRefused);

	if (refused !== undefined) {
		return { status: 'failed', refusal: refused.error, retry };
	}

	return {
		status: 'ready',
		items: results.flatMap(itemsOf),
		pages: results.flatMap(dataOf),
		hasMore: query.hasNextPage,
		isLoadingMore: query.isFetchingNextPage,
		isStale: query.isPlaceholderData,
		loadMore: () => void query.fetchNextPage(),
		loadAll,
	};
}

function nextCursorOf<TPage extends CursorPage>(lastPage: ApiResult<TPage>): string | null {
	return lastPage.ok ? lastPage.data.nextCursor : null;
}

function isRefused<TPage>(result: ApiResult<TPage>): result is ApiFailure {
	return !result.ok;
}

function itemsOf<TPage extends CursorPage>(result: ApiResult<TPage>): ReadonlyArray<ItemOf<TPage>> {
	return result.ok ? result.data.items : [];
}

function dataOf<TPage>(result: ApiResult<TPage>): ReadonlyArray<TPage> {
	return result.ok ? [result.data] : [];
}
