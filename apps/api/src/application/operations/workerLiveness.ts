import type { Clock } from '../shared/clock';
import type { WorkerHeartbeats } from './workerHeartbeats';

// The worker beats every minute: five beats missed mean it stopped, hung or never started.
const WORKER_SILENCE_LIMIT_MS = 5 * 60_000;

export type IsWorkerAlive = () => Promise<boolean>;

/**
 * Whether the worker beat recently enough to be running its tasks.
 */
export function buildIsWorkerAlive(beats: Pick<WorkerHeartbeats, 'lastBeatAt'>, clock: Clock): IsWorkerAlive {
	return async function isWorkerAlive(): Promise<boolean> {
		const lastBeatAt = await beats.lastBeatAt();

		if (lastBeatAt === null) {
			return false;
		}

		return clock().getTime() - lastBeatAt.getTime() <= WORKER_SILENCE_LIMIT_MS;
	};
}
