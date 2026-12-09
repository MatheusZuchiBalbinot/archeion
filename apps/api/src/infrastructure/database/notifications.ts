import { sql } from 'drizzle-orm';

import type { DriveChange, UserId } from '@archeion/shared';

import { MAX_NOTIFY_PAYLOAD_BYTES, NOTIFY_CHANNEL, WORK_QUEUES, type WorkQueue } from '../../constants/archeion';
import type { Executor } from './database';

export type OwnerChange = {
	readonly ownerId: UserId;
	readonly change: DriveChange;
};

/** A wake-up lost (no worker listening) costs nothing but time: the worker also looks on its own, in rounds. */
export async function wakeWorker(executor: Executor, queue: WorkQueue): Promise<void> {
	await executor.execute(sql`select pg_notify(${NOTIFY_CHANNEL.work}, ${queue})`);
}

export function workQueueOf(payload: string): WorkQueue | null {
	return WORK_QUEUES.find((queue) => queue === payload) ?? null;
}

// Too large to fit, it goes without its folders: the pages then fetch everything again.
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
