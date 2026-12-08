import { sql } from 'drizzle-orm';

import type { DriveChange, UserId } from '@archeion/shared';

import { MAX_NOTIFY_PAYLOAD_BYTES, NOTIFY_CHANNEL, WORK_QUEUES, type WorkQueue } from '../../constants/archeion';
import type { Executor } from './database';

// What the API's listener reads from the changes channel.
export type OwnerChange = {
	readonly ownerId: UserId;
	readonly change: DriveChange;
};

/**
 * Wakes the worker's round of the queue when the transaction that queued work commits. A wake-up lost
 * (no worker listening) costs nothing but time: the worker also looks on its own, in rounds.
 */
export async function wakeWorker(executor: Executor, queue: WorkQueue): Promise<void> {
	await executor.execute(sql`select pg_notify(${NOTIFY_CHANNEL.work}, ${queue})`);
}

// The queue a wake-up names; null for anything else said on the channel.
export function workQueueOf(payload: string): WorkQueue | null {
	return WORK_QUEUES.find((queue) => queue === payload) ?? null;
}

// Tells the owner's open pages what changed, at the commit. Too large to fit, it goes without its
// folders: the pages then fetch everything again.
export async function notifyChange(executor: Executor, ownerChange: OwnerChange): Promise<void> {
	await executor.execute(sql`select pg_notify(${NOTIFY_CHANNEL.changes}, ${payloadOf(ownerChange)})`);
}

function payloadOf(ownerChange: OwnerChange): string {
	const payload = JSON.stringify(ownerChange);

	if (Buffer.byteLength(payload) <= MAX_NOTIFY_PAYLOAD_BYTES) {
		return payload;
	}

	return JSON.stringify({ ...ownerChange, change: { ...ownerChange.change, folderIds: [] } });
}
