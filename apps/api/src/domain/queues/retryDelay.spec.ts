import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { QUEUE_RETRY } from '../../constants/archeion';
import { retryDelaySeconds } from './retryDelay';

const attempts = fc.integer({ min: 1, max: 1000 });

describe('retryDelaySeconds', () => {
	it('waits the base delay after the first try, and twice as long after each one more', () => {
		expect([1, 2, 3].map(retryDelaySeconds)).toEqual([
			QUEUE_RETRY.baseDelaySeconds,
			QUEUE_RETRY.baseDelaySeconds * 2,
			QUEUE_RETRY.baseDelaySeconds * 4,
		]);
	});

	it('never waits less than the base nor more than the longest delay', () => {
		fc.assert(
			fc.property(attempts, (tries) => {
				const delay = retryDelaySeconds(tries);

				return delay >= QUEUE_RETRY.baseDelaySeconds && delay <= QUEUE_RETRY.maxDelaySeconds;
			}),
		);
	});

	it('never waits less after more tries', () => {
		fc.assert(fc.property(attempts, (tries) => retryDelaySeconds(tries + 1) >= retryDelaySeconds(tries)));
	});
});
