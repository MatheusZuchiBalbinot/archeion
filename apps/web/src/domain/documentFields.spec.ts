import { describe, expect, it } from 'vitest';

import { centsOf, formatAmount, formatCalendarDate } from './documentFields';

describe('documentFields', () => {
	it('shows an amount in its currency, or as a plain number without one', () => {
		expect(formatAmount(51_234, 'BRL', 'pt-BR').replace(/\s/g, ' ')).toBe('R$ 512,34');
		expect(formatAmount(51_234, null, 'en')).toBe('512.34');
	});

	it('keeps a calendar day on its day whatever the time zone', () => {
		expect(formatCalendarDate('2026-10-05', 'en')).toBe('Oct 5, 2026');
	});

	it('reads typed units as cents, with a comma or a dot, and nothing for what is not a number', () => {
		expect(centsOf('512,34')).toBe(51_234);
		expect(centsOf(' 500 ')).toBe(50_000);
		expect(centsOf('')).toBeNull();
		expect(centsOf('quinhentos')).toBeNull();
		expect(centsOf('-3')).toBeNull();
	});
});
