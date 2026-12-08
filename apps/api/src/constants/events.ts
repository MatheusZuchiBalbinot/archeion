import { literalsOf } from '@archeion/shared';

// The product events the app logs, by name.

export const PRODUCT_EVENT = {
	ai_request_failed: 'ai_request_failed',
	file_previewed: 'file_previewed',
	file_uploaded: 'file_uploaded',
	search_performed: 'search_performed',
	share_link_created: 'share_link_created',
} as const;

// How a file came to be ready: a new one, a new content for one that was there, or one sent through
// an upload link by someone without an account.
export const FILE_ARRIVALS = ['created', 'updated', 'received'] as const;

export const FILE_ARRIVAL = literalsOf(FILE_ARRIVALS);

// Who hears the domain events besides the item history, each one delivered on its own, tried again
// when it fails. As a tuple too: the database's enum is built from the same list.
export const EVENT_CONSUMERS = ['account_email', 'product_metrics'] as const;

export const EVENT_CONSUMER = literalsOf(EVENT_CONSUMERS);

// The worker's queues a notification on the work channel names, so only that round runs at once.
export const WORK_QUEUES = ['rewinds', 'copies', 'deliveries'] as const;

export const WORK_QUEUE = literalsOf(WORK_QUEUES);

export type WorkQueue = (typeof WORK_QUEUES)[number];

// The Postgres channels: one wakes the worker when work is queued, the other carries what changed in
// an owner's drive to the API's open event streams. Both are delivered at the commit.
export const NOTIFY_CHANNEL = {
	work: 'archeion_work',
	changes: 'archeion_changes',
} as const;

// Postgres refuses a notification payload of 8000 bytes or more; a change too large to tell goes
// without its folders, and the page fetches the whole drive again instead.
export const MAX_NOTIFY_PAYLOAD_BYTES = 7900;
