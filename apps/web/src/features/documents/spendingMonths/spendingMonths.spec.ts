import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { changeFromPrevious, monthsBetween, niceCeiling, spendingSeriesOf } from './spendingMonths';

describe('spendingSeriesOf', () => {
	it('fills the months with nothing spent, and sums, averages and finds the peak over all of them', () => {
		const series = spendingSeriesOf([
			{ month: '2026-12', currency: 'BRL', amountCents: 30_000 },
			{ month: '2026-10', currency: 'BRL', amountCents: 90_000 },
			{ month: '2027-01', currency: 'BRL', amountCents: 0 },
		]);

		expect(series?.months.map((entry) => [entry.month, entry.amountCents])).toEqual([
			['2026-10', 90_000],
			['2026-11', 0],
			['2026-12', 30_000],
			['2027-01', 0],
		]);
		expect(series?.totalCents).toBe(120_000);
		expect(series?.averageCents).toBe(30_000);
		expect(series?.peak.month).toBe('2026-10');
		expect(series?.scaleMaxCents).toBe(100_000);
	});

	it('charts only the currency with most spent, and nothing for a single month', () => {
		const series = spendingSeriesOf([
			{ month: '2026-01', currency: 'USD', amountCents: 500 },
			{ month: '2026-01', currency: 'BRL', amountCents: 1000 },
			{ month: '2026-02', currency: 'BRL', amountCents: 1000 },
		]);

		expect(series?.currency).toBe('BRL');
		expect(spendingSeriesOf([{ month: '2026-01', currency: 'BRL', amountCents: 1000 }])).toBeNull();
		expect(spendingSeriesOf([])).toBeNull();
	});
});

describe('changeFromPrevious', () => {
	it('says how much a month moved, and nothing after a month without spending', () => {
		expect(changeFromPrevious({ month: '2026-01', amountCents: 200 }, { month: '2026-02', amountCents: 250 })).toBe(
			0.25,
		);
		expect(changeFromPrevious({ month: '2026-01', amountCents: 0 }, { month: '2026-02', amountCents: 250 })).toBeNull();
		expect(changeFromPrevious(undefined, { month: '2026-02', amountCents: 250 })).toBeNull();
	});
});

describe('niceCeiling', () => {
	it('rounds up to a 1, 2, 2.5 or 5 step and never goes below the value nor past ten times it', () => {
		expect(niceCeiling(887_980)).toBe(1_000_000);
		expect(niceCeiling(210_000)).toBe(250_000);
		fc.assert(
			fc.property(fc.integer({ min: 1, max: 1e12 }), (value) => {
				const ceiling = niceCeiling(value);

				return ceiling >= value && ceiling < value * 10;
			}),
		);
	});
});

describe('monthsBetween', () => {
	it('walks across the turn of the year', () => {
		expect(monthsBetween('2025-11', '2026-02')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
	});
});
