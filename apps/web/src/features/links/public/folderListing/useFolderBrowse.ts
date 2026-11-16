import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query';

import type { FolderBrowse, NodeId, PublicFolderEntry } from '@archeion/shared';

import { shouldRetryQuery, throwingTransient } from '@/api/apiQuery';
import type { ApiResult } from '@/api/client';
import { browseFolderLink } from '@/api/links/folderLinksApi';
import { QUERY_KEYS } from '@/api/queryKeys';

export type FolderBrowseState =
	| { status: 'loading' }
	// Expired, revoked, its password changed or the folder gone while the page was open: one failure.
	| { status: 'unavailable' }
	| { status: 'failed'; retry: () => void }
	| {
			status: 'ready';
			path: FolderBrowse['path'];
			items: ReadonlyArray<PublicFolderEntry>;
			hasMore: boolean;
			isLoadingMore: boolean;
			loadMore: () => void;
	  };

export type FolderBrowseInput = {
	readonly token: string;
	// The password the page was unlocked with; null for a link without one.
	readonly password: string | null;
	// Null for the shared folder itself.
	readonly folderId: NodeId | null;
};

/**
 * One folder of a shared folder, a server page at a time.
 */
export function useFolderBrowse({ token, password, folderId }: FolderBrowseInput): FolderBrowseState {
	const initialPageParam: string | undefined = undefined;
	const options = infiniteQueryOptions({
		queryKey: QUERY_KEYS.publicFolderBrowse(token, folderId),
		queryFn: ({ pageParam }) => throwingTransient(browseFolderLink(token, { password, folderId, cursor: pageParam })),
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
	const first = pages[0];

	if (hasFailedPage || first === undefined || !first.ok) {
		return { status: 'unavailable' };
	}

	return {
		status: 'ready',
		path: first.data.path,
		items: pages.flatMap((page) => (page.ok ? page.data.items : [])),
		hasMore: query.hasNextPage,
		isLoadingMore: query.isFetchingNextPage,
		loadMore: () => void query.fetchNextPage(),
	};
}

function readNextCursor(lastPage: ApiResult<FolderBrowse>): string | undefined {
	if (!lastPage.ok) {
		return undefined;
	}

	return lastPage.data.nextCursor ?? undefined;
}
