import type { ErrorCode } from '@archeion/shared';

// The API's own codes, plus the failures that never reach it, never come back readable, or come
// from the storage a file is sent to directly.
export type ApiErrorCode = ErrorCode | 'network_error' | 'invalid_response' | 'storage_rejected';
