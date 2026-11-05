import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DeadlinePassedError, withinDeadline } from './deadline';

const DEADLINE_MS = 1000;

describe('withinDeadline', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('gives the work’s answer when it comes in time, and leaves no timer behind', async () => {
		await expect(withinDeadline(Promise.resolve('texto'), DEADLINE_MS)).resolves.toBe('texto');
		expect(vi.getTimerCount()).toBe(0);
	});

	it('gives up once the deadline passes on work that never ends', async () => {
		const waiting = withinDeadline(new Promise<string>(() => undefined), DEADLINE_MS);
		const outcome = expect(waiting).rejects.toBeInstanceOf(DeadlinePassedError);

		await vi.advanceTimersByTimeAsync(DEADLINE_MS);
		await outcome;
	});
});
