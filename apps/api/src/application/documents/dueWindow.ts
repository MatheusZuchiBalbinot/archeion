import { MS_PER_DAY } from '@archeion/shared';

import type { DueWindow } from './documentReads';

const ISO_DATE_LENGTH = 10;

/**
 * From today to so many days ahead, as calendar days. Days are counted in UTC: a due date has no
 * time, and a day's difference at the edges of the window does not change what to pay soon.
 */
export function dueWindowOf(now: Date, days: number): DueWindow {
	return { from: isoDateOf(now), to: isoDateOf(new Date(now.getTime() + days * MS_PER_DAY)) };
}

export function isoDateOf(instant: Date): string {
	return instant.toISOString().slice(0, ISO_DATE_LENGTH);
}
