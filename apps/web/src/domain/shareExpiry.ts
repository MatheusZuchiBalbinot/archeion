// From here on a link is about to stop working, and the shared page says so.
export const EXPIRING_SOON_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Whether a link that works until `until` stops within the next few days.
 */
export function isExpiringSoon(until: Date, now: Date): boolean {
	return until.getTime() - now.getTime() <= EXPIRING_SOON_DAYS * DAY_MS;
}
