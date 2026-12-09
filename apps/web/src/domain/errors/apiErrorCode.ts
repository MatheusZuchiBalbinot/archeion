import type { ErrorCode } from '@archeion/shared';

// Plus the failures that never reach the API, never come back readable, or come from the storage a file is sent to
// directly.
export type ApiErrorCode = ErrorCode | 'network_error' | 'invalid_response' | 'storage_rejected';
