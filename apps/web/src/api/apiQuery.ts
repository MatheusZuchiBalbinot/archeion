import { queryOptions, type DataTag, type QueryKey, type UndefinedInitialDataOptions } from '@tanstack/react-query';

import { MS_PER_SECOND } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { API_ERROR_CODE } from '@/constants/archeion';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';

// What a query factory gives `useQuery`: the options, with the key tagged with the answer's type so
// `getQueryData` and `setQueryData` know it too.
export type ApiQuery<T> = UndefinedInitialDataOptions<ApiResult<T>, Error, ApiResult<T>, QueryKey> & {
	queryKey: DataTag<QueryKey, ApiResult<T>, Error>;
};

/**
 * A failure that may pass on its own: thrown to the TanStack Query, which keeps the answer it had,
 * tries again and marks the query failed only once the tries run out.
 */
export class ApiQueryError extends Error {
	readonly code: ApiErrorCode;
	readonly retryAfterMs: number | undefined;

	constructor(code: ApiErrorCode, retryAfterMs: number | undefined) {
		super(code);
		this.name = 'ApiQueryError';
		this.code = code;
		this.retryAfterMs = retryAfterMs;
	}
}

// Failures that say nothing about what was asked: the network, a deploy, a busy or failing server.
// The rest (not found, signed out) is an answer, kept as data for the screen to show.
const TRANSIENT_ERRORS: ReadonlySet<ApiErrorCode> = new Set([
	API_ERROR_CODE.network_error,
	API_ERROR_CODE.invalid_response,
	API_ERROR_CODE.server_busy,
	API_ERROR_CODE.rate_limited,
	API_ERROR_CODE.internal_error,
]);
const MAX_QUERY_RETRIES = 3;
const MAX_RETRY_DELAY_MS = 30 * MS_PER_SECOND;

/**
 * The options of a query to the API, kept by `queryKey` (one of `QUERY_KEYS`).
 */
export function apiQuery<T>(queryKey: QueryKey, queryFn: () => Promise<ApiResult<T>>): ApiQuery<T> {
	return queryOptions({ queryKey, queryFn: () => throwingTransient(queryFn()), retry: shouldRetryQuery });
}

/**
 * Answers the result, or throws it as an `ApiQueryError` when the failure may pass on its own.
 */
export async function throwingTransient<T>(pending: Promise<ApiResult<T>>): Promise<ApiResult<T>> {
	const result = await pending;

	if (!result.ok && TRANSIENT_ERRORS.has(result.error)) {
		throw new ApiQueryError(result.error, result.retryAfterMs);
	}

	return result;
}

/**
 * Tries a query again only after a failure that may pass, a few times.
 */
export function shouldRetryQuery(failureCount: number, error: Error): boolean {
	return error instanceof ApiQueryError && failureCount < MAX_QUERY_RETRIES;
}

/**
 * How long to wait before trying a query again: what the server asked (Retry-After), or a wait
 * that doubles at each try.
 */
export function queryRetryDelay(failureCount: number, error: Error): number {
	const serverDelay = error instanceof ApiQueryError ? error.retryAfterMs : undefined;

	if (serverDelay !== undefined) {
		return serverDelay;
	}

	return Math.min(MS_PER_SECOND * 2 ** failureCount, MAX_RETRY_DELAY_MS);
}
