import { eq, sql } from 'drizzle-orm';

import type { WorkerHeartbeats } from '../../application/operations/workerHeartbeats';
import type { Database } from './database';
import { workerHeartbeats } from './schema';

// One row for the worker, whatever instance writes it: the health asks whether any of them is alive.
const WORKER = 'worker';

export function createWorkerHeartbeats(database: Database): WorkerHeartbeats {
	return { record, lastBeatAt };

	// The database clock, as every time comparison in the app.
	async function record(): Promise<void> {
		await database
			.insert(workerHeartbeats)
			.values({ name: WORKER, beatAt: sql`now()` })
			.onConflictDoUpdate({ target: workerHeartbeats.name, set: { beatAt: sql`now()` } });
	}

	async function lastBeatAt(): Promise<Date | null> {
		const [row] = await database
			.select({ beatAt: workerHeartbeats.beatAt })
			.from(workerHeartbeats)
			.where(eq(workerHeartbeats.name, WORKER));

		return row?.beatAt ?? null;
	}
}
