import type { TFunction } from 'i18next';

import { MAX_ITEMS_PER_USER } from '@archeion/shared';

import { API_ERROR_CODE } from '@/constants/archeion';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';

/**
 * Every code has its own words (the locale's type requires them), so the only "something went wrong" left is the
 * server's own failure.
 */
export function describeApiError(code: ApiErrorCode, t: TFunction): string {
	if (code === API_ERROR_CODE.item_limit_reached) {
		return t('apiErrors.item_limit_reached', { limit: MAX_ITEMS_PER_USER });
	}

	return t(`apiErrors.${code}`);
}
