import { EXPIRING_SOON_DAYS, MS_PER_DAY } from '@archeion/shared';

/**
 * Whether a link that works until `until` stops within the next few days.
 */
export function isExpiringSoon(until: Date, now: Date): boolean {
	return until.getTime() - now.getTime() <= EXPIRING_SOON_DAYS * MS_PER_DAY;
}
