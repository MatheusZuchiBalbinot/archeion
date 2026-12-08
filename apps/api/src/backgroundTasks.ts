import { MS_PER_DAY } from '@archeion/shared';

import type { WorkerTasks } from './composition/workerTasks';
import { STATUS, type WorkQueue } from './constants/archeion';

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
// The queues' rounds run as soon as the database wakes the worker; their own looks are only for a
// wake-up lost (no listener at that moment) and for the rows waiting to be tried again.
// A confirmed rewind: once one ran, the next goes soon after.
export const REWIND_IDLE_DELAY_MS = 5000;
export const REWIND_BUSY_DELAY_MS = 200;
// A folder's copy: its files one after the other while any wait, with a breath between them, so a
// file that keeps failing never spins the worker.
export const COPY_IDLE_DELAY_MS = 5000;
export const COPY_BUSY_DELAY_MS = 50;
// The events' emails and counts: the next right after one is handed over.
export const DELIVERY_IDLE_DELAY_MS = 5000;
export const DELIVERY_BUSY_DELAY_MS = 20;
// Often enough that the health, which calls a worker stopped after a few minutes, never misses one.
export const HEARTBEAT_INTERVAL_MS = 60_000;

export type BackgroundTasks = {
	// Stops starting new work, and resolves once the work already running has finished.
	readonly stop: () => Promise<void>;
	// Runs the queue's round now: work was just queued.
	readonly wake: (queue: WorkQueue) => void;
};

type Rounds = {
	readonly stop: () => void;
	readonly wake: () => void;
};

/**
 * Starts the work that runs besides the requests: the daily cleanup (the object deletions left
 * queued, the expired trash, the old history) right away and then once a day, and the content
 * indexer, the confirmed rewinds, the folders' copies and the events' deliveries in rounds. Locally
 * the worker process runs this; in production a schedule and a storage event will call the same tasks.
 */
export function startBackgroundTasks(tasks: WorkerTasks, log: TaskLogger): BackgroundTasks {
	const running = new Set<Promise<void>>();

	function track(work: Promise<void>): void {
		running.add(work);
		void work.finally(() => running.delete(work));
	}

	const cleanupTimer = setInterval(() => track(runDailyCleanup(tasks, log)), DAILY_CLEANUP_INTERVAL_MS);
	const indexing = startRounds(() => indexContents(tasks, log), CONTENT_INDEX_IDLE_DELAY_MS, track);
	const heartbeat = startRounds(() => beat(tasks, log), 0, track);
	const queues: Readonly<Record<WorkQueue, Rounds>> = {
		rewinds: startRounds(() => runRewinds(tasks, log), REWIND_IDLE_DELAY_MS, track),
		copies: startRounds(() => runCopies(tasks, log), COPY_IDLE_DELAY_MS, track),
		deliveries: startRounds(() => runDeliveries(tasks, log), DELIVERY_IDLE_DELAY_MS, track),
	};

	track(runDailyCleanup(tasks, log));

	async function stop(): Promise<void> {
		clearInterval(cleanupTimer);

		for (const rounds of [indexing, heartbeat, ...Object.values(queues)]) {
			rounds.stop();
		}

		await Promise.all(running);
	}

	function wake(queue: WorkQueue): void {
		queues[queue].wake();
	}

	return { stop, wake };
}

// One round after the other ends, never two at once; each round says how long until the next. Woken,
// the next round runs now, or right after the one running, which may have missed the new work.
function startRounds(round: () => Promise<number>, firstDelayMs: number, track: (work: Promise<void>) => void): Rounds {
	let timer: NodeJS.Timeout | null = null;
	let isStopped = false;
	let isRunning = false;
	let isWoken = false;

	function schedule(delayMs: number): void {
		timer = setTimeout(() => track(runRound()), delayMs);
	}

	async function runRound(): Promise<void> {
		timer = null;
		isRunning = true;
		isWoken = false;

		const delayMs = await round();

		isRunning = false;

		if (!isStopped) {
			schedule(isWoken ? 0 : delayMs);
		}
	}

	function wake(): void {
		if (isStopped) {
			return;
		}

		if (isRunning) {
			isWoken = true;

			return;
		}

		if (timer !== null) {
			clearTimeout(timer);
		}

		schedule(0);
	}

	function stop(): void {
		isStopped = true;

		if (timer !== null) {
			clearTimeout(timer);
		}
	}

	schedule(firstDelayMs);

	return { stop, wake };
}

// The delay before the next round: none right after a rewind ran, a moment when none waited.
async function runRewinds(tasks: WorkerTasks, log: TaskLogger): Promise<number> {
	try {
		const run = await tasks.runRewindJobs();

		if (run.status === STATUS.idle) {
			return REWIND_IDLE_DELAY_MS;
		}

		if (run.status === STATUS.failed) {
			log.warn({ err: run.error, jobId: run.jobId, isGivenUp: run.isGivenUp }, 'a confirmed rewind failed');
		}

		return REWIND_BUSY_DELAY_MS;
	} catch (error) {
		// Safe to leave: a job not taken waits for the next round.
		log.warn({ err: error }, 'could not run a rewind round');

		return REWIND_IDLE_DELAY_MS;
	}
}

// The delay before the next round: none while files of a copy wait, a moment when none does.
async function runCopies(tasks: WorkerTasks, log: TaskLogger): Promise<number> {
	try {
		const run = await tasks.runCopyJobs();

		if (run.status === STATUS.idle) {
			return COPY_IDLE_DELAY_MS;
		}

		if (run.status === STATUS.failed) {
			log.warn({ err: run.error, nodeId: run.nodeId }, 'a file of a folder copy could not be copied');
		}

		return COPY_BUSY_DELAY_MS;
	} catch (error) {
		// Safe to leave: a file claimed and not finished is taken again after a few minutes.
		log.warn({ err: error }, 'could not run a copy round');

		return COPY_IDLE_DELAY_MS;
	}
}

// The delay before the next round: none to speak of while deliveries are due, a moment when none is.
async function runDeliveries(tasks: WorkerTasks, log: TaskLogger): Promise<number> {
	try {
		const run = await tasks.runDeliveries();

		if (run.status === STATUS.idle) {
			return DELIVERY_IDLE_DELAY_MS;
		}

		if (run.status === STATUS.failed) {
			log.warn({ err: run.error, consumer: run.consumer, eventId: run.eventId, isSetAside: run.isSetAside }, 'an event delivery failed');
		}

		return DELIVERY_BUSY_DELAY_MS;
	} catch (error) {
		// Safe to leave: a delivery claimed and not finished is taken again after a few minutes.
		log.warn({ err: error }, 'could not run a delivery round');

		return DELIVERY_IDLE_DELAY_MS;
	}
}

// The delay before the next round: short while files are waiting, longer once all are read.
async function indexContents(tasks: WorkerTasks, log: TaskLogger): Promise<number> {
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

async function beat(tasks: WorkerTasks, log: TaskLogger): Promise<number> {
	try {
		await tasks.recordHeartbeat();
	} catch (error) {
		// Safe to leave: the next beat writes it again, and a beat missed for long is what the health
		// is meant to show.
		log.warn({ err: error }, 'could not record the worker heartbeat');
	}

	return HEARTBEAT_INTERVAL_MS;
}

// What is past its time goes once a day, in one worker at a time.
async function runDailyCleanup(tasks: WorkerTasks, log: TaskLogger): Promise<void> {
	try {
		const hasRun = await tasks.runCleanupAlone(() => cleanUp(tasks, log));

		if (!hasRun) {
			log.info({}, 'another worker is running the daily cleanup');
		}
	} catch (error) {
		// Safe to leave: nothing was claimed, and the next start or day tries again.
		log.warn({ err: error }, 'could not claim the daily cleanup');
	}
}

// The trash beyond its retention first: the objects of what it deletes join the queue that comes
// right after. Then the old history and what abandoned uploads still hold, and last the recount of
// the usage counters, once everything that changes them has run.
async function cleanUp(tasks: WorkerTasks, log: TaskLogger): Promise<void> {
	await purgeExpiredTrash(tasks, log);
	await purgeObjectDeletions(tasks, log);
	await purgeOldEvents(tasks, log);
	await releaseStaleUploads(tasks, log);
	await checkUsageCounters(tasks, log);
}

// Only told, never fixed here: a counter that drifted means a write path is wrong, and rewriting the
// counter would hide which one. Each line carries the owner and both numbers, for an alarm to pick up.
async function checkUsageCounters(tasks: WorkerTasks, log: TaskLogger): Promise<void> {
	try {
		const drifts = await tasks.findUsageDrift();

		for (const drift of drifts) {
			log.warn({ ...drift }, 'the usage counters of an owner do not match their items');
		}

		log.info({ driftedOwners: drifts.length }, 'checked the usage counters');
	} catch (error) {
		// Safe to leave: it only reads, and tomorrow reads again.
		log.warn({ err: error }, 'could not check the usage counters');
	}
}

async function releaseStaleUploads(tasks: WorkerTasks, log: TaskLogger): Promise<void> {
	try {
		const { failures, owners } = await tasks.releaseStaleUploads();

		for (const failure of failures) {
			log.warn({ err: failure.error, ownerId: failure.ownerId }, 'could not release the stale uploads of an owner');
		}

		log.info({ owners }, 'released stale uploads');
	} catch (error) {
		// Safe to leave: the owner's next upload frees them on the way, and tomorrow tries again.
		log.warn({ err: error }, 'could not release stale uploads');
	}
}

async function purgeOldEvents(tasks: WorkerTasks, log: TaskLogger): Promise<void> {
	try {
		const deletedEvents = await tasks.purgeOldEvents(new Date());

		log.info({ deletedEvents }, 'purged old activity');
	} catch (error) {
		// Safe to leave: what is left is only history, tried again tomorrow.
		log.warn({ err: error }, 'could not purge old activity');
	}
}

async function purgeExpiredTrash(tasks: WorkerTasks, log: TaskLogger): Promise<void> {
	try {
		const { failures, ...purged } = await tasks.purgeExpiredTrash(new Date());

		for (const failure of failures) {
			log.warn({ err: failure.error, ownerId: failure.ownerId }, 'could not purge the expired trash of an owner');
		}

		log.info(purged, 'purged expired trash');
	} catch (error) {
		// Safe to leave: the rows that went are gone, their objects stay queued, the rest waits for tomorrow.
		log.warn({ err: error }, 'could not purge expired trash');
	}
}

async function purgeObjectDeletions(tasks: WorkerTasks, log: TaskLogger): Promise<void> {
	try {
		const deletedObjects = await tasks.purgeObjectDeletions();

		log.info({ deletedObjects }, 'purged queued object deletions');
	} catch (error) {
		// Safe to leave: the keys stay queued for the owner's next empty or the worker's next start.
		log.warn({ err: error }, 'could not purge queued object deletions');
	}
}
