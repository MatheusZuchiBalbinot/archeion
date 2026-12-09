import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { MAX_ITEMS_PER_USER } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';

describe('describeApiError', () => {
	const t = i18n.t.bind(i18n);

	it('says what happened for each code, not that something went wrong', () => {
		expect(describeApiError('quota_exceeded', t)).toBe(i18n.t('apiErrors.quota_exceeded'));
		expect(describeApiError('network_error', t)).not.toBe(describeApiError('internal_error', t));
	});

	it('names the item limit', () => {
		expect(describeApiError('item_limit_reached', t)).toBe(
			i18n.t('apiErrors.item_limit_reached', { limit: MAX_ITEMS_PER_USER }),
		);
	});
});
