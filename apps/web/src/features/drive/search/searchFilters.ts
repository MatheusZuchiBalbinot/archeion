import { MS_PER_DAY, searchTypeSchema, sizeRangeSchema, type SearchType, type SizeRange } from '@archeion/shared';

import { MODIFIED_PERIOD } from '@/constants/archeion';

export type ModifiedPeriod = 'week' | 'month' | 'year';

const DAYS_IN_PERIOD: Readonly<Record<ModifiedPeriod, number>> = { week: 7, month: 30, year: 365 };

// The address is the person's to edit: anything that is not a known filter means no filter.
export function toSearchType(value: string | null): SearchType | null {
	const parsed = searchTypeSchema.safeParse(value);

	return parsed.success ? parsed.data : null;
}

export function toSizeRange(value: string | null): SizeRange | null {
	const parsed = sizeRangeSchema.safeParse(value);

	return parsed.success ? parsed.data : null;
}

export function toModifiedPeriod(value: string | null): ModifiedPeriod | null {
	return value === MODIFIED_PERIOD.week || value === MODIFIED_PERIOD.month || value === MODIFIED_PERIOD.year ? value : null;
}

// The same, counted from the moment of the request.
export function sinceNow(period: ModifiedPeriod): string {
	return sinceOf(period, new Date());
}

// When a period starts, counted back from now, as the API takes it.
function sinceOf(period: ModifiedPeriod, now: Date): string {
	return new Date(now.getTime() - DAYS_IN_PERIOD[period] * MS_PER_DAY).toISOString();
}
