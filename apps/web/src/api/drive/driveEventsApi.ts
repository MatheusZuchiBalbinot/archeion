import { API_PATHS, DRIVE_STREAM_EVENT, driveChangeSchema, type DriveChange } from '@archeion/shared';

export type DriveEventHandlers = {
	readonly onChange: (change: DriveChange) => void;
	// Changes may have gone unheard: everything shown is fetched again.
	readonly onResync: () => void;
};

export type DriveEvents = {
	// Opens the stream of the owner's drive; the function returned closes it for good.
	readonly connect: (handlers: DriveEventHandlers) => () => void;
	// Resolves at the job's next change, or after a while without one: a copy or a rewind is asked
	// about then. The while is long when the stream tells, and a moment when it cannot.
	readonly waitForJobChange: (jobId: string) => Promise<void>;
};

// The part of the browser's EventSource used here.
export type EventStream = {
	readonly readyState: number;
	addEventListener(type: string, listener: (event: Event) => void): void;
	close(): void;
};

export type EventStreamFactory = (url: string) => EventStream;

type JobWaiter = {
	readonly jobId: string;
	readonly wake: () => void;
};

// The EventSource's state once it gave up (an answer other than the stream: signed out, too many tabs).
const STREAM_CLOSED = 2;
// After a refusal the browser tries no more; the page asks again this much later.
const REOPEN_DELAY_MS = 30_000;
const JOB_WAIT_WITH_STREAM_MS = 15_000;
const JOB_WAIT_WITHOUT_STREAM_MS = 1000;
// The jobs whose change came while nobody waited, kept for a wait that starts right after.
const MAX_UNCLAIMED_JOBS = 50;

/**
 * The drive's event stream over a factory of EventSource, so a test can hand it a fake.
 */
export function createDriveEvents(createStream: EventStreamFactory): DriveEvents {
	const waiters = new Set<JobWaiter>();
	const unclaimedJobs = new Set<string>();
	let isOpen = false;

	function connect(handlers: DriveEventHandlers): () => void {
		let stream: EventStream | null = null;
		let reopenTimer: ReturnType<typeof setTimeout> | null = null;
		let hasOpened = false;
		let isStopped = false;

		function open(): void {
			const opened = createStream(API_PATHS.driveEvents);

			reopenTimer = null;
			opened.addEventListener('open', handleOpen);
			opened.addEventListener('error', handleError);
			opened.addEventListener(DRIVE_STREAM_EVENT.change, handleChange);
			opened.addEventListener(DRIVE_STREAM_EVENT.resync, () => handlers.onResync());
			stream = opened;
		}

		function handleOpen(): void {
			isOpen = true;

			// Back after a drop: what changed meanwhile went unheard.
			if (hasOpened) {
				handlers.onResync();
			}

			hasOpened = true;
		}

		// The browser reconnects on its own after a drop; after a refusal it stops, and so the page
		// asks again later.
		function handleError(): void {
			isOpen = false;

			const isGivenUp = stream?.readyState === STREAM_CLOSED;

			if (isGivenUp && !isStopped) {
				reopenTimer = setTimeout(open, REOPEN_DELAY_MS);
			}
		}

		function handleChange(event: Event): void {
			const change = changeOf(event);

			if (change === null) {
				return;
			}

			handlers.onChange(change);
			wakeJob(change.jobId);
		}

		function disconnect(): void {
			isStopped = true;
			isOpen = false;
			stream?.close();

			if (reopenTimer !== null) {
				clearTimeout(reopenTimer);
			}
		}

		open();

		return disconnect;
	}

	function wakeJob(jobId: string | null): void {
		if (jobId === null) {
			return;
		}

		const waiting = [...waiters].filter((waiter) => waiter.jobId === jobId);

		if (waiting.length === 0) {
			rememberUnclaimed(jobId);

			return;
		}

		for (const waiter of waiting) {
			waiter.wake();
		}
	}

	function rememberUnclaimed(jobId: string): void {
		unclaimedJobs.delete(jobId);
		unclaimedJobs.add(jobId);

		const [oldest] = unclaimedJobs;

		if (unclaimedJobs.size > MAX_UNCLAIMED_JOBS && oldest !== undefined) {
			unclaimedJobs.delete(oldest);
		}
	}

	function waitForJobChange(jobId: string): Promise<void> {
		if (unclaimedJobs.delete(jobId)) {
			return Promise.resolve();
		}

		return new Promise((resolve) => {
			const timer = setTimeout(wake, isOpen ? JOB_WAIT_WITH_STREAM_MS : JOB_WAIT_WITHOUT_STREAM_MS);
			const waiter: JobWaiter = { jobId, wake };

			function wake(): void {
				clearTimeout(timer);
				waiters.delete(waiter);
				resolve();
			}

			waiters.add(waiter);
		});
	}

	return { connect, waitForJobChange };
}

// One for the page: every part of it hears the same stream.
export const driveEvents = createDriveEvents((url) => new EventSource(url));

function changeOf(event: Event): DriveChange | null {
	if (!(event instanceof MessageEvent) || typeof event.data !== 'string') {
		return null;
	}

	const parsed = driveChangeSchema.safeParse(parseJson(event.data));

	return parsed.success ? parsed.data : null;
}

function parseJson(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		// Not JSON: the schema refuses it as it would any other shape.
		return null;
	}
}
