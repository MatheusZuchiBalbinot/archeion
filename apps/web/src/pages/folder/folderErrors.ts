import type { TFunction } from 'i18next';

import type { ApiErrorCode } from '@/api/client';

// The failures the person can fix in the form itself; anything else goes to a toast.
const FIELD_ERROR_KEYS = {
	validation_failed: 'folders.errors.invalidName',
	name_conflict: 'folders.errors.nameConflict',
	invalid_move: 'folders.errors.invalidMove',
} as const;

type FieldErrorCode = keyof typeof FIELD_ERROR_KEYS;

/**
 * The message to show next to the field, or null when the error is not the person's to fix.
 */
export function describeFieldError(code: ApiErrorCode, t: TFunction): string | null {
	if (!isFieldErrorCode(code)) {
		return null;
	}

	return t(FIELD_ERROR_KEYS[code]);
}

function isFieldErrorCode(code: ApiErrorCode): code is FieldErrorCode {
	return code in FIELD_ERROR_KEYS;
}
