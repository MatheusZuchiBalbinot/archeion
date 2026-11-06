import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createAbandonedWorkGate, DeadlinePassedError, StillBusyError, withinDeadline } from './deadline';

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

describe('createAbandonedWorkGate', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('starts nothing beside work given up on until it ends, and fails what waits too long', async () => {
		const gate = createAbandonedWorkGate(DEADLINE_MS);
		let finishSlow: (value: string) => void = () => undefined;
		const slow = gate.run(() => new Promise<string>((resolve) => (finishSlow = resolve)));
		const slowOutcome = expect(slow).rejects.toBeInstanceOf(DeadlinePassedError);

		await vi.advanceTimersByTimeAsync(DEADLINE_MS);
		await slowOutcome;

		const started = vi.fn(() => Promise.resolve('rápido'));
		const tooLong = gate.run(started);
		const tooLongOutcome = expect(tooLong).rejects.toBeInstanceOf(StillBusyError);

		await vi.advanceTimersByTimeAsync(DEADLINE_MS);
		await tooLongOutcome;
		expect(started).not.toHaveBeenCalled();

		finishSlow('lento');
		await vi.advanceTimersByTimeAsync(0);

		await expect(gate.run(started)).resolves.toBe('rápido');
	});
});
