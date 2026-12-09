import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { formatMonth, movedMonthOf, parseMonth, type MonthValue } from './monthValue';

const NOVEMBER_2026: MonthValue = { year: 2026, monthIndex: 10 };
const monthArbitrary = fc.record({
	year: fc.integer({ min: 1000, max: 9999 }),
	monthIndex: fc.integer({ min: 0, max: 11 }),
});

describe('monthValue', () => {
	it('reads back any month it writes', () => {
		fc.assert(
			fc.property(monthArbitrary, (month) => {
				expect(parseMonth(formatMonth(month))).toEqual(month);
			}),
		);
	});

	it.each(['', '2026-13', '2026-00', '2026-1', 'novembro'])('reads %j as no month', (value) => {
		expect(parseMonth(value)).toBeNull();
	});

	it.each([
		['ArrowLeft', { year: 2026, monthIndex: 9 }],
		['ArrowRight', { year: 2026, monthIndex: 11 }],
		['ArrowUp', { year: 2026, monthIndex: 7 }],
		['ArrowDown', { year: 2027, monthIndex: 1 }],
		['Home', { year: 2026, monthIndex: 0 }],
		['End', { year: 2026, monthIndex: 11 }],
		['PageUp', { year: 2025, monthIndex: 10 }],
		['PageDown', { year: 2027, monthIndex: 10 }],
	])('moves %s from November 2026', (key, expected) => {
		expect(movedMonthOf(key, NOVEMBER_2026)).toEqual(expected);
	});

	it('crosses into the last year leftwards from January', () => {
		expect(movedMonthOf('ArrowLeft', { year: 2026, monthIndex: 0 })).toEqual({ year: 2025, monthIndex: 11 });
	});

	it('ignores any other key', () => {
		expect(movedMonthOf('a', NOVEMBER_2026)).toBeNull();
	});
});
