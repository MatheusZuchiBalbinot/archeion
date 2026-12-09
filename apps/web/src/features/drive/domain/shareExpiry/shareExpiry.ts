import { EXPIRING_SOON_DAYS, MS_PER_DAY } from '@archeion/shared';

export function isExpiringSoon(until: Date, now: Date): boolean {
	return until.getTime() - now.getTime() <= EXPIRING_SOON_DAYS * MS_PER_DAY;
}
