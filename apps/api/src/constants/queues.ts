// How the worker's queues try again: a row that failed waits the base delay, twice as long after each
// more failure, and never past the longest. A delivery past its tries is set aside, not tried again.
export const QUEUE_RETRY = {
	baseDelaySeconds: 30,
	maxDelaySeconds: 3600,
} as const;

export const MAX_DELIVERY_ATTEMPTS = 8;

// A row claimed longer ago than this was left by a worker that stopped, and is taken again.
export const QUEUE_RECLAIM_AFTER_SECONDS = 300;
