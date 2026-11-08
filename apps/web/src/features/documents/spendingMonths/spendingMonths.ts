import type { DocumentSummary } from '@archeion/shared';

export type SpendingMonth = {
	// "YYYY-MM".
	readonly month: string;
	readonly amountCents: number;
};

// What the chart draws: one currency, every month from the first to the last.
export type SpendingSeries = {
	readonly currency: string;
	// A month with nothing spent is there too, at zero: the gaps are part of the story.
	readonly months: ReadonlyArray<SpendingMonth>;
	readonly totalCents: number;
	readonly averageCents: number;
	readonly peak: SpendingMonth;
	// The top of the scale: a round amount just above the peak, so the gridlines read easily.
	readonly scaleMaxCents: number;
};

const MONTHS_PER_YEAR = 12;
// The steps a round scale top takes inside each power of ten.
const NICE_STEPS: ReadonlyArray<number> = [1, 2, 2.5, 5, 10];

/**
 * The spending to chart, in the currency with most spent (amounts in different currencies are never
 * added), or null with fewer than two months: one bar compares nothing.
 */
export function spendingSeriesOf(spentByMonth: DocumentSummary['spentByMonth']): SpendingSeries | null {
	const currency = mainCurrencyOf(spentByMonth);
	const spent = new Map(spentByMonth.filter((entry) => entry.currency === currency).map((entry) => [entry.month, entry.amountCents]));
	const sortedMonths = [...spent.keys()].toSorted();
	const first = sortedMonths[0];
	const last = sortedMonths.at(-1);

	if (first === undefined || last === undefined || first === last) {
		return null;
	}

	const months = monthsBetween(first, last).map((month) => ({ month, amountCents: spent.get(month) ?? 0 }));
	const totalCents = months.reduce((sum, entry) => sum + entry.amountCents, 0);
	const peak = months.reduce((largest, entry) => (entry.amountCents > largest.amountCents ? entry : largest));

	return { currency, months, totalCents, averageCents: Math.round(totalCents / months.length), peak, scaleMaxCents: niceCeiling(peak.amountCents) };
}

// How much a month moved from the one before, as a fraction; null when the one before spent nothing.
export function changeFromPrevious(previous: SpendingMonth | undefined, current: SpendingMonth): number | null {
	if (previous === undefined || previous.amountCents === 0) {
		return null;
	}

	return (current.amountCents - previous.amountCents) / previous.amountCents;
}

// The smallest 1, 2, 2.5 or 5 times a power of ten at or above the value.
export function niceCeiling(value: number): number {
	if (value <= 0) {
		return 1;
	}

	const magnitude = 10 ** Math.floor(Math.log10(value));
	const step = NICE_STEPS.find((candidate) => candidate * magnitude >= value) ?? 10;

	return step * magnitude;
}

// Every "YYYY-MM" from the first to the last, both included.
export function monthsBetween(first: string, last: string): ReadonlyArray<string> {
	const months: string[] = [];
	const end = indexOfMonth(last);

	for (let index = indexOfMonth(first); index <= end; index += 1) {
		months.push(monthOfIndex(index));
	}

	return months;
}

function mainCurrencyOf(spentByMonth: DocumentSummary['spentByMonth']): string {
	const byCurrency = new Map<string, number>();

	for (const entry of spentByMonth) {
		byCurrency.set(entry.currency, (byCurrency.get(entry.currency) ?? 0) + entry.amountCents);
	}

	return [...byCurrency].toSorted((left, right) => right[1] - left[1])[0]?.[0] ?? '';
}

function indexOfMonth(month: string): number {
	const [year = 0, monthNumber = 1] = month.split('-').map(Number);

	return year * MONTHS_PER_YEAR + monthNumber - 1;
}

function monthOfIndex(index: number): string {
	const year = Math.floor(index / MONTHS_PER_YEAR);
	const monthNumber = (index % MONTHS_PER_YEAR) + 1;

	return `${String(year)}-${String(monthNumber).padStart(2, '0')}`;
}
