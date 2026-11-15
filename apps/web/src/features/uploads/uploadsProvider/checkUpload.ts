import type { FileDto } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { completeUpload } from '@/api/drive/uploadsApi';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';

// What a moment later may fix: a hiccup on the way or on the server, the server asking to wait,
// or the storage not showing the bytes yet. The bytes are already sent, so the same upload is
// checked again instead of starting over, which would find its own name taken.
const TRANSIENT_FAILURES: ReadonlySet<ApiErrorCode> = new Set<ApiErrorCode>([
	'server_busy',
	'rate_limited',
	'network_error',
	'invalid_response',
	'internal_error',
	'upload_not_received',
]);

// Before each automatic try after the first: past a busy moment, short enough to wait for.
const RETRY_DELAYS_MS: ReadonlyArray<number> = [1_000, 3_000];

/**
 * Asks the API to check and publish what was sent, trying again a couple of times when the failure
 * may pass. The API answers a repeated check of a published upload with its file. Never throws.
 */
export function checkUpload(uploadId: string, signal: AbortSignal): Promise<ApiResult<FileDto>> {
	return checkWithDelays(uploadId, signal, RETRY_DELAYS_MS);
}

async function checkWithDelays(uploadId: string, signal: AbortSignal, delays: ReadonlyArray<number>): Promise<ApiResult<FileDto>> {
	const result = await completeUpload(uploadId, signal);
	const [delay, ...laterDelays] = delays;
	const isWorthAnotherTry = !result.ok && TRANSIENT_FAILURES.has(result.error) && !signal.aborted;

	if (!isWorthAnotherTry || delay === undefined) {
		return result;
	}

	await waitUnlessAborted(delay, signal);

	if (signal.aborted) {
		return result;
	}

	return checkWithDelays(uploadId, signal, laterDelays);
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
