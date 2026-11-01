import { describe, expect, it } from 'vitest';

import { MIN_RENEW_DELAY_MS, RENEW_AHEAD_MS, renewalDelay } from './albumRenewal';

const NOW = new Date('2026-11-01T12:00:00.000Z');
const FIVE_MINUTES_MS = 5 * 60 * 1000;

describe('renewalDelay', () => {
	it('asks again a little before the links expire', () => {
		expect(renewalDelay(new Date(NOW.getTime() + FIVE_MINUTES_MS), NOW)).toBe(FIVE_MINUTES_MS - RENEW_AHEAD_MS);
	});

	it('waits a moment rather than asking in a loop when they already expired', () => {
		expect(renewalDelay(new Date(NOW.getTime() - FIVE_MINUTES_MS), NOW)).toBe(MIN_RENEW_DELAY_MS);
		expect(renewalDelay(new Date(NOW.getTime() + RENEW_AHEAD_MS), NOW)).toBe(MIN_RENEW_DELAY_MS);
	});
});
