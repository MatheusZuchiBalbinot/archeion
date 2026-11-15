import type { ApiResult } from '@/api/client';
import { API_ERROR_CODE } from '@/constants/archeion';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';

// What a moment later may fix: a hiccup on the way or on the server, the server asking to wait, or
// the storage not showing the bytes yet. The bytes are already sent, so the same upload is checked
// again instead of starting over, which would find its own name taken (and, through a link, spend
// another of its files).
const TRANSIENT_FAILURES: ReadonlySet<ApiErrorCode> = new Set<ApiErrorCode>([
	API_ERROR_CODE.server_busy,
	API_ERROR_CODE.rate_limited,
	API_ERROR_CODE.network_error,
	API_ERROR_CODE.invalid_response,
	API_ERROR_CODE.internal_error,
	API_ERROR_CODE.upload_not_received,
]);

// Before each automatic try after the first: past a busy moment, short enough to wait for.
const RETRY_DELAYS_MS: ReadonlyArray<number> = [1_000, 3_000];

export function isTransientCheckFailure(error: ApiErrorCode): boolean {
	return TRANSIENT_FAILURES.has(error);
}

/**
 * Asks the API to check and publish what was sent, the owner's own upload or a link's, trying again
 * a couple of times when the failure may pass. The API answers a repeated check of a published
 * upload as it did the first. Never throws.
 */
export function checkSentUpload<T>(check: (signal: AbortSignal) => Promise<ApiResult<T>>, signal: AbortSignal): Promise<ApiResult<T>> {
	return checkWithDelays(check, signal, RETRY_DELAYS_MS);
}

async function checkWithDelays<T>(
	check: (signal: AbortSignal) => Promise<ApiResult<T>>,
	signal: AbortSignal,
	delays: ReadonlyArray<number>,
): Promise<ApiResult<T>> {
	const result = await check(signal);
	const [delay, ...laterDelays] = delays;
	const isWorthAnotherTry = !result.ok && isTransientCheckFailure(result.error) && !signal.aborted;

	if (!isWorthAnotherTry || delay === undefined) {
		return result;
	}

	await waitUnlessAborted(delay, signal);

	if (signal.aborted) {
		return result;
	}

	return checkWithDelays(check, signal, laterDelays);
}

function waitUnlessAborted(ms: number, signal: AbortSignal): Promise<void> {
	return new Promise((resolve) => {
		function finish(): void {
			clearTimeout(timer);
			signal.removeEventListener('abort', finish);
			resolve();
		}

		const timer = setTimeout(finish, ms);

		signal.addEventListener('abort', finish, { once: true });
	});
}
