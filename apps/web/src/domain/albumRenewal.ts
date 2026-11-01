// Fresh links are asked for this long before the ones in hand stop working.
export const RENEW_AHEAD_MS = 30_000;
// Never sooner than this, should the browser's clock and the server's disagree.
export const MIN_RENEW_DELAY_MS = 10_000;

/**
 * How long until an album's signed links should be asked for again: a little before they expire,
 * and never in a tight loop when they already have.
 */
export function renewalDelay(expiresAt: Date, now: Date): number {
	const untilExpiry = expiresAt.getTime() - now.getTime();

	return Math.max(MIN_RENEW_DELAY_MS, untilExpiry - RENEW_AHEAD_MS);
}
