import { dateTimeFormat, relativeTimeFormat } from '@/lib/locale';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const DAYS_SHOWN_AS_AGO = 7;
// "Yesterday" rather than "1 day ago".
const NUMERIC_AUTO: Intl.RelativeTimeFormatOptions = { numeric: 'auto' };
const THIS_YEAR_DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
const OTHER_YEAR_DATE: Intl.DateTimeFormatOptions = { dateStyle: 'medium' };

/**
 * When something happened, the way people say it: "2 minutes ago", "yesterday", "12 Oct", and the
 * full date once it is from another year.
 */
export function formatRelativeDate(date: Date, now: Date, locale: string): string {
	const elapsedMs = now.getTime() - date.getTime();
	const relative = relativeTimeFormat(locale, NUMERIC_AUTO);

	// A clock a little ahead of the server's never makes it "in the future".
	if (elapsedMs < MINUTE_MS) {
		return relative.format(0, 'second');
	}

	if (elapsedMs < HOUR_MS) {
		return relative.format(-Math.floor(elapsedMs / MINUTE_MS), 'minute');
	}

	if (elapsedMs < DAY_MS) {
		return relative.format(-Math.floor(elapsedMs / HOUR_MS), 'hour');
	}

	const days = calendarDaysBetween(date, now);

	if (days < DAYS_SHOWN_AS_AGO) {
		return relative.format(-days, 'day');
	}

	const isThisYear = date.getFullYear() === now.getFullYear();
	const options = isThisYear ? THIS_YEAR_DATE : OTHER_YEAR_DATE;

	return dateTimeFormat(locale, options).format(date);
}

// Midnights crossed, so a day and two hours from 01:00 is "yesterday", not "1 day ago" by the clock.
function calendarDaysBetween(earlier: Date, later: Date): number {
	const startOf = (date: Date): number => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

	return Math.round((startOf(later) - startOf(earlier)) / DAY_MS);
}
