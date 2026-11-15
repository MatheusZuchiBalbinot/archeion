import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query';

import type { DocumentEntry, DocumentPage } from '@archeion/shared';

import { shouldRetryQuery, throwingTransient } from '@/api/apiQuery';
import type { ApiResult } from '@/api/client';
import { listDocuments } from '@/api/drive/documentsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import type { DocumentFilters } from '@/domain/documents/documentFilters';

export type Documents =
	| { status: 'loading' }
	| { status: 'failed'; retry: () => void }
	| { status: 'ready'; entries: ReadonlyArray<DocumentEntry>; hasMore: boolean; isLoadingMore: boolean; loadMore: () => void };

/**
 * The documents with fields read, under the page's filters, a server page at a time. Under the
 * `folders` key: reading a document's fields, or trashing it, refreshes the list.
 */
export function useDocuments(filters: DocumentFilters): Documents {
	const initialPageParam: string | null = null;
	const options = infiniteQueryOptions({
		queryKey: QUERY_KEYS.documents(filters),
		queryFn: ({ pageParam }) => throwingTransient(listDocuments(filters, pageParam)),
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
		entries: pages.flatMap((page) => (page.ok ? page.data.items : [])),
		hasMore: query.hasNextPage,
		isLoadingMore: query.isFetchingNextPage,
		loadMore: () => void query.fetchNextPage(),
	};
}

function readNextCursor(lastPage: ApiResult<DocumentPage>): string | undefined {
	if (!lastPage.ok) {
		return undefined;
	}

	return lastPage.data.nextCursor ?? undefined;
}
