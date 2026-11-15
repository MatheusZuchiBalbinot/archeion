import type { Clock } from '../shared/clock';

// The worker beats every minute: five beats missed mean it stopped, hung or never started.
const WORKER_SILENCE_LIMIT_MS = 5 * 60_000;

// Where the worker's last beat is read.
export type WorkerBeats = {
	lastBeatAt(): Promise<Date | null>;
};

export type IsWorkerAlive = () => Promise<boolean>;

/**
 * Whether the worker beat recently enough to be running its tasks.
 */
export function buildIsWorkerAlive(beats: WorkerBeats, clock: Clock): IsWorkerAlive {
	return async function isWorkerAlive(): Promise<boolean> {
		const lastBeatAt = await beats.lastBeatAt();

		if (lastBeatAt === null) {
			return false;
		}

		return clock().getTime() - lastBeatAt.getTime() <= WORKER_SILENCE_LIMIT_MS;
	};
}
