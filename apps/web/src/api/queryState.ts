import type { ApiResult } from '@/api/client';

export type QueryState<TData> = { status: 'loading' } | { status: 'failed'; retry: () => void } | { status: 'ready'; data: TData };

// The part of a TanStack Query result this reads.
type ApiQuery<TData> = {
	readonly data: ApiResult<TData> | undefined;
	readonly isError: boolean;
	readonly refetch: () => Promise<unknown>;
};

/**
 * What a query of the API amounts to on screen: still loading, failed (with a way to try again),
 * or ready. A failure never passes for an empty answer.
 */
export function queryStateOf<TData>(query: ApiQuery<TData>): QueryState<TData> {
	const retry = (): void => void query.refetch();

	if (query.data === undefined) {
		return query.isError ? { status: 'failed', retry } : { status: 'loading' };
	}

	if (!query.data.ok) {
		return { status: 'failed', retry };
	}

	return { status: 'ready', data: query.data.data };
}
