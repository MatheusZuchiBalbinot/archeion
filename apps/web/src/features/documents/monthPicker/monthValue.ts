import { KEY } from '@/constants/archeion';

// A month as an `<input type="month">` writes it, the form the API takes: "2026-11".
export type MonthValue = {
	readonly year: number;
	// 0 for January, as Date counts them.
	readonly monthIndex: number;
};

const MONTH_VALUE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const MONTHS_IN_YEAR = 12;
const GRID_COLUMNS = 3;
const MONTH_DIGITS = 2;

export function parseMonth(value: string): MonthValue | null {
	const match = MONTH_VALUE.exec(value);

	if (match === null) {
		return null;
	}

	return { year: Number(match[1]), monthIndex: Number(match[2]) - 1 };
}

export function formatMonth(month: MonthValue): string {
	return `${String(month.year)}-${String(month.monthIndex + 1).padStart(MONTH_DIGITS, '0')}`;
}

export function monthOf(date: Date): MonthValue {
	return { year: date.getFullYear(), monthIndex: date.getMonth() };
}

/**
 * Where a key moves the focus in the grid of a year's months, three a row: the arrows by one and
 * by a row, Home and End to the year's ends, Page Up and Page Down to the same month a year away.
 * Moving past either end of the year crosses into the next or the last one. Null for other keys.
 */
export function movedMonthOf(key: string, month: MonthValue): MonthValue | null {
	const step = stepOf(key, month.monthIndex);

	if (step === null) {
		return null;
	}

	const index = month.year * MONTHS_IN_YEAR + month.monthIndex + step;

	return { year: Math.floor(index / MONTHS_IN_YEAR), monthIndex: index % MONTHS_IN_YEAR };
}

function stepOf(key: string, monthIndex: number): number | null {
	switch (key) {
		case KEY.arrowLeft:
			return -1;
		case KEY.arrowRight:
			return 1;
		case KEY.arrowUp:
			return -GRID_COLUMNS;
		case KEY.arrowDown:
			return GRID_COLUMNS;
		case KEY.home:
			return -monthIndex;
		case KEY.end:
			return MONTHS_IN_YEAR - 1 - monthIndex;
		case KEY.pageUp:
			return -MONTHS_IN_YEAR;
		case KEY.pageDown:
			return MONTHS_IN_YEAR;
		default:
			return null;
	}
}
