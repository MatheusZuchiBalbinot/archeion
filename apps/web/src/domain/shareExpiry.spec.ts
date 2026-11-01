import { describe, expect, it } from 'vitest';

import { EXPIRING_SOON_DAYS } from '@archeion/shared';

import { isExpiringSoon } from './shareExpiry';

const NOW = new Date('2026-10-31T12:00:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;

describe('isExpiringSoon', () => {
	it('flags a link that stops within the next days, and not one that lasts longer', () => {
		expect(isExpiringSoon(new Date(NOW.getTime() + DAY_MS), NOW)).toBe(true);
		expect(isExpiringSoon(new Date(NOW.getTime() + EXPIRING_SOON_DAYS * DAY_MS), NOW)).toBe(true);
		expect(isExpiringSoon(new Date(NOW.getTime() + EXPIRING_SOON_DAYS * DAY_MS + 1), NOW)).toBe(false);
	});
});
