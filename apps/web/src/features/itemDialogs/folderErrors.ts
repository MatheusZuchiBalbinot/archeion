import type { TFunction } from 'i18next';

import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';

// The failures the person can fix in the form itself; anything else goes to a toast.
const FIELD_ERROR_KEYS = {
	validation_failed: 'folders.errors.invalidName',
	name_conflict: 'folders.errors.nameConflict',
	invalid_move: 'folders.errors.invalidMove',
	// Renaming a file: the new extension must be one of the same content type.
	file_type_not_allowed: 'folders.errors.fileTypeNotAllowed',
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
