import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { groupByDay } from './dayGroups';

describe('groupByDay', () => {
	it('puts the items of one local day together, in the order given', () => {
		const items = [new Date(2026, 9, 30, 23, 59), new Date(2026, 9, 30, 0, 1), new Date(2026, 9, 29, 12), new Date(2026, 8, 29, 12)];

		const groups = groupByDay(items, (date) => date);

		expect(groups.map((group) => [group.key, group.items.length])).toEqual([
			['2026-10-30', 2],
			['2026-10-29', 1],
			['2026-09-29', 1],
		]);
	});

	it('keeps every item, once and in order, for any dates sorted newest first', () => {
		const dates = fc.array(fc.date({ min: new Date(2020, 0, 1), max: new Date(2030, 0, 1), noInvalidDate: true }));

		fc.assert(
			fc.property(dates, (unsorted) => {
				const sorted = unsorted.toSorted((left, right) => right.getTime() - left.getTime());
				const groups = groupByDay(sorted, (date) => date);

				expect(groups.flatMap((group) => group.items)).toEqual(sorted);
				expect(new Set(groups.map((group) => group.key)).size).toBe(groups.length);
			}),
		);
	});
});
