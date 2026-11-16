import { allowedFileTypeOf, MAX_FILE_SIZE_BYTES, nodeNameSchema, type ErrorCode } from '@archeion/shared';

import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';

// Why a file was not uploaded, in terms the person can act on.
export type UploadFailure =
	| 'typeNotAllowed'
	| 'empty'
	| 'tooLarge'
	| 'invalidName'
	| 'nameConflict'
	| 'quotaExceeded'
	// The whole service holds all it may, whatever this account has left.
	| 'serviceFull'
	| 'itemLimitReached'
	| 'contentRejected'
	| 'tooManyUploads'
	| 'generic';

// What the browser can tell on its own, before any request.
export type LocalUploadFailure = Extract<UploadFailure, 'typeNotAllowed' | 'empty' | 'tooLarge' | 'invalidName'>;

// The same refusals in the API's words, for the pages that show failures by code (an upload link's).
const ERROR_CODE_BY_LOCAL_FAILURE: Readonly<Record<LocalUploadFailure, ErrorCode>> = {
	typeNotAllowed: 'file_type_not_allowed',
	empty: 'validation_failed',
	tooLarge: 'payload_too_large',
	invalidName: 'validation_failed',
};

const FAILURE_BY_ERROR_CODE: ReadonlyMap<ApiErrorCode, UploadFailure> = new Map<ErrorCode, UploadFailure>([
	['file_type_not_allowed', 'typeNotAllowed'],
	['validation_failed', 'invalidName'],
	['name_conflict', 'nameConflict'],
	['quota_exceeded', 'quotaExceeded'],
	['storage_budget_spent', 'serviceFull'],
	['item_limit_reached', 'itemLimitReached'],
	['file_content_rejected', 'contentRejected'],
	['rate_limited', 'tooManyUploads'],
]);

/**
 * The checks the browser can make before asking the API, with the same rules: a file that fails
 * here never leaves the computer. Null when the file may be sent. Where the server keeps
 * download-only files, any name goes; a known one is still checked by the API against its content.
 */
export function checkBeforeUpload(file: File, acceptsDownloadOnlyFiles: boolean): LocalUploadFailure | null {
	const isTypeRefused = !acceptsDownloadOnlyFiles && allowedFileTypeOf(file.name) === null;

	if (isTypeRefused) {
		return 'typeNotAllowed';
	}

	if (file.size === 0) {
		return 'empty';
	}

	if (file.size > MAX_FILE_SIZE_BYTES) {
		return 'tooLarge';
	}

	return nodeNameSchema.safeParse(file.name).success ? null : 'invalidName';
}

export function errorCodeOfLocalFailure(failure: LocalUploadFailure): ErrorCode {
	return ERROR_CODE_BY_LOCAL_FAILURE[failure];
}

export function uploadFailureOf(code: ApiErrorCode): UploadFailure {
	return FAILURE_BY_ERROR_CODE.get(code) ?? 'generic';
}

// What a second try can fix: a hiccup, or the API asking to slow down. The rest needs a change first.
const RETRYABLE_FAILURES: ReadonlySet<UploadFailure> = new Set<UploadFailure>(['generic', 'tooManyUploads']);

export function isRetryable(failure: UploadFailure): boolean {
	return RETRYABLE_FAILURES.has(failure);
}
