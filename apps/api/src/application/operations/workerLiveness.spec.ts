import { describe, expect, it } from 'vitest';

import type { WorkerHeartbeats } from './workerHeartbeats';
import { buildIsWorkerAlive } from './workerLiveness';

const NOW = new Date('2026-11-15T12:00:00Z');
const MS_PER_MINUTE = 60_000;

function beatsAt(lastBeatAt: Date | null): Pick<WorkerHeartbeats, 'lastBeatAt'> {
	return { lastBeatAt: () => Promise.resolve(lastBeatAt) };
}

function minutesBefore(minutes: number): Date {
	return new Date(NOW.getTime() - minutes * MS_PER_MINUTE);
}

describe('buildIsWorkerAlive', () => {
	it('takes a worker that beat a few minutes ago for alive', async () => {
		expect(await buildIsWorkerAlive(beatsAt(minutesBefore(4)), () => NOW)()).toBe(true);
	});

	it('takes a worker silent for more than five minutes for stopped', async () => {
		expect(await buildIsWorkerAlive(beatsAt(minutesBefore(6)), () => NOW)()).toBe(false);
	});

	it('takes a worker that never beat for stopped', async () => {
		expect(await buildIsWorkerAlive(beatsAt(null), () => NOW)()).toBe(false);
	});
});
