import { MS_PER_DAY } from '@archeion/shared';

import { dateTimeFormat, relativeTimeFormat } from '@/lib/locale';

// "Today" and "yesterday" read better than a date; further back, the weekday and the date.
const DAYS_SAID_IN_WORDS = 2;
// "Yesterday" rather than "1 day ago".
const NUMERIC_AUTO: Intl.RelativeTimeFormatOptions = { numeric: 'auto' };

/**
 * A calendar day as a heading: "today", "yesterday", "Wednesday, 28 October", with the year once
 * it is another one.
 */
export function formatDay(date: Date, now: Date, locale: string): string {
	const days = Math.round((startOfDay(now) - startOfDay(date)) / MS_PER_DAY);

	if (days >= 0 && days < DAYS_SAID_IN_WORDS) {
		return relativeTimeFormat(locale, NUMERIC_AUTO).format(-days, 'day');
	}

	const isThisYear = date.getFullYear() === now.getFullYear();
	const options: Intl.DateTimeFormatOptions = isThisYear
		? { weekday: 'long', day: 'numeric', month: 'long' }
		: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };

	return dateTimeFormat(locale, options).format(date);
}

function startOfDay(date: Date): number {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}
