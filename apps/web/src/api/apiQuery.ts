import { queryOptions, type DataTag, type QueryKey, type UndefinedInitialDataOptions } from '@tanstack/react-query';

import type { ApiResult } from '@/api/client';

// What a query factory gives `useQuery`: the options, with the key tagged with the answer's type so
// `getQueryData` and `setQueryData` know it too.
export type ApiQuery<T> = UndefinedInitialDataOptions<ApiResult<T>, Error, ApiResult<T>, QueryKey> & {
	queryKey: DataTag<QueryKey, ApiResult<T>, Error>;
};

/**
 * The options of a query to the API, kept by `queryKey` (one of `QUERY_KEYS`).
 */
export function apiQuery<T>(queryKey: QueryKey, queryFn: () => Promise<ApiResult<T>>): ApiQuery<T> {
	return queryOptions({ queryKey, queryFn });
}
