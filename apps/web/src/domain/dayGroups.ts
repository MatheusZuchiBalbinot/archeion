export type DayGroup<TItem> = {
	// The local calendar day ("2026-10-30"), month ("2026-10") or year ("2026").
	readonly key: string;
	readonly date: Date;
	readonly items: ReadonlyArray<TItem>;
};

/**
 * Splits items already in time order into runs of the same local calendar day, keeping the order.
 */
export function groupByDay<TItem>(items: ReadonlyArray<TItem>, dateOf: (item: TItem) => Date): ReadonlyArray<DayGroup<TItem>> {
	return groupConsecutive(items, dateOf, dayKeyOf);
}

/**
 * The same, by local calendar month.
 */
export function groupByMonth<TItem>(items: ReadonlyArray<TItem>, dateOf: (item: TItem) => Date): ReadonlyArray<DayGroup<TItem>> {
	return groupConsecutive(items, dateOf, monthKeyOf);
}

/**
 * The same, by calendar year.
 */
export function groupByYear<TItem>(items: ReadonlyArray<TItem>, dateOf: (item: TItem) => Date): ReadonlyArray<DayGroup<TItem>> {
	return groupConsecutive(items, dateOf, (date) => String(date.getFullYear()));
}

function groupConsecutive<TItem>(
	items: ReadonlyArray<TItem>,
	dateOf: (item: TItem) => Date,
	keyOf: (date: Date) => string,
): ReadonlyArray<DayGroup<TItem>> {
	return items.reduce<ReadonlyArray<DayGroup<TItem>>>((groups, item) => {
		const date = dateOf(item);
		const key = keyOf(date);
		const last = groups.at(-1);

		if (last?.key !== key) {
			return [...groups, { key, date, items: [item] }];
		}

		return [...groups.slice(0, -1), { ...last, items: [...last.items, item] }];
	}, []);
}

function monthKeyOf(date: Date): string {
	return dayKeyOf(date).slice(0, '2026-10'.length);
}

function dayKeyOf(date: Date): string {
	return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}
