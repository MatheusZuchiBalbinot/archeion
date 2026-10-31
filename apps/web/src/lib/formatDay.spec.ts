import { describe, expect, it } from 'vitest';

import { formatDay } from './formatDay';

const NOW = new Date(2026, 9, 30, 10);

describe('formatDay', () => {
	it('says today and yesterday in words', () => {
		expect(formatDay(new Date(2026, 9, 30, 0, 5), NOW, 'pt-BR')).toBe('hoje');
		expect(formatDay(new Date(2026, 9, 29, 23), NOW, 'en')).toBe('yesterday');
	});

	it('gives the weekday and the date further back, with the year once it is another', () => {
		expect(formatDay(new Date(2026, 9, 28), NOW, 'en')).toBe('Wednesday, October 28');
		expect(formatDay(new Date(2025, 9, 28), NOW, 'en')).toBe('Tuesday, October 28, 2025');
	});
});
