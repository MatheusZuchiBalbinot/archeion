import { ERROR_CODE } from '@archeion/shared';

// The API's codes, plus the failures that never reach it, never come back readable, or come from
// the storage a file is sent to directly.
export const API_ERROR_CODE = {
	...ERROR_CODE,
	network_error: 'network_error',
	invalid_response: 'invalid_response',
	storage_rejected: 'storage_rejected',
} as const;
