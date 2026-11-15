import type { InfiniteData } from '@tanstack/react-query';

// What an infinite query gives back after asking for its next page.
type NextPageResult<TPage> = {
	readonly hasNextPage: boolean;
	// A page that failed after its tries keeps its cursor, so the walk would ask for it forever.
	readonly isError: boolean;
	readonly data?: InfiniteData<TPage, unknown>;
};

type PagedQuery<TPage> = {
	readonly hasNextPage: boolean;
	readonly data?: InfiniteData<TPage, unknown>;
	readonly fetchNextPage: () => Promise<NextPageResult<TPage>>;
};

/**
 * Follows the cursor to the end and answers every page, the ones already loaded included. A page
 * that fails ends the walk with the pages that came.
 */
export async function fetchEveryPage<TPage>(query: PagedQuery<TPage>): Promise<ReadonlyArray<TPage>> {
	let pages = query.data?.pages ?? [];
	let hasNextPage = query.hasNextPage;

	while (hasNextPage) {
		const result = await query.fetchNextPage();

		pages = result.data?.pages ?? pages;
		hasNextPage = result.hasNextPage && !result.isError;
	}

	return pages;
}
