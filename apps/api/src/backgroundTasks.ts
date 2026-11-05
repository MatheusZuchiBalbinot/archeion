import { MS_PER_DAY } from '@archeion/shared';

import type { StartupTasks } from './composition/startupTasks';

// The part of a logger the tasks write to; pino's, and Fastify's, fit.
export type TaskLogger = {
	info(fields: object, message: string): void;
	warn(fields: object, message: string): void;
};

// The trash retention counts in days: once a day is often enough to honor it.
export const DAILY_CLEANUP_INTERVAL_MS = MS_PER_DAY;
// Reading new files: soon after an upload, then right away again while files are waiting.
export const CONTENT_INDEX_IDLE_DELAY_MS = 5000;
export const CONTENT_INDEX_BUSY_DELAY_MS = 200;

// Stops starting new work, and resolves once the work already running has finished.
export type StopBackgroundTasks = () => Promise<void>;

/**
 * Starts the work that runs besides the requests: the daily cleanup (the object deletions left
 * queued, the expired trash, the old history) right away and then once a day, and the content
 * indexer in rounds. Locally the worker process runs this; in production a schedule and a storage
 * event will call the same tasks.
 */
export function startBackgroundTasks(tasks: StartupTasks, log: TaskLogger): StopBackgroundTasks {
	const running = new Set<Promise<void>>();

	function track(work: Promise<void>): void {
		running.add(work);
		void work.finally(() => running.delete(work));
	}

	const cleanupTimer = setInterval(() => track(runDailyCleanup(tasks, log)), DAILY_CLEANUP_INTERVAL_MS);
	const stopIndexing = startContentIndexing(tasks, log, track);

	track(runDailyCleanup(tasks, log));

	return async () => {
		clearInterval(cleanupTimer);
		stopIndexing();
		await Promise.all(running);
	};
}

// New files are read in rounds, one round after the other ends: never two at once.
function startContentIndexing(tasks: StartupTasks, log: TaskLogger, track: (work: Promise<void>) => void): () => void {
	let timer: NodeJS.Timeout | null = null;
	let isStopped = false;

	function schedule(delayMs: number): void {
		timer = setTimeout(() => track(runRound()), delayMs);
	}

	async function runRound(): Promise<void> {
		const delayMs = await indexContents(tasks, log);

		if (!isStopped) {
			schedule(delayMs);
		}
	}

	schedule(CONTENT_INDEX_IDLE_DELAY_MS);

	return () => {
		isStopped = true;

		if (timer !== null) {
			clearTimeout(timer);
		}
	};
}

// The delay before the next round: short while files are waiting, longer once all are read.
async function indexContents(tasks: StartupTasks, log: TaskLogger): Promise<number> {
	try {
		const round = await tasks.indexUnreadContents();

		for (const failure of round.failures) {
			log.warn({ err: failure.error, fileId: failure.fileId }, 'could not read the content of a file');
		}

		return round.indexed > 0 ? CONTENT_INDEX_BUSY_DELAY_MS : CONTENT_INDEX_IDLE_DELAY_MS;
	} catch (error) {
		// Safe to leave: nothing was half written, and the next round tries the same files again.
		log.warn({ err: error }, 'could not run a content indexing round');

		return CONTENT_INDEX_IDLE_DELAY_MS;
	}
}

// What is past its time goes once a day: the trash beyond its retention, then the old history.
async function runDailyCleanup(tasks: StartupTasks, log: TaskLogger): Promise<void> {
	await purgeObjectDeletions(tasks, log);
	await purgeExpiredTrash(tasks, log);
	await purgeOldEvents(tasks, log);
}

async function purgeOldEvents(tasks: StartupTasks, log: TaskLogger): Promise<void> {
	try {
		const deletedEvents = await tasks.purgeOldEvents(new Date());

		log.info({ deletedEvents }, 'purged old activity');
	} catch (error) {
		// Safe to leave: what is left is only history, tried again tomorrow.
		log.warn({ err: error }, 'could not purge old activity');
	}
}

async function purgeExpiredTrash(tasks: StartupTasks, log: TaskLogger): Promise<void> {
	try {
		const purged = await tasks.purgeExpiredTrash(new Date());

		log.info(purged, 'purged expired trash');
	} catch (error) {
		// Safe to leave: the rows that went are gone, their objects stay queued, the rest waits for tomorrow.
		log.warn({ err: error }, 'could not purge expired trash');
	}
}

async function purgeObjectDeletions(tasks: StartupTasks, log: TaskLogger): Promise<void> {
	try {
		const deletedObjects = await tasks.purgeObjectDeletions();

		log.info({ deletedObjects }, 'purged queued object deletions');
	} catch (error) {
		// Safe to leave: the keys stay queued for the owner's next empty or the worker's next start.
		log.warn({ err: error }, 'could not purge queued object deletions');
	}
}
