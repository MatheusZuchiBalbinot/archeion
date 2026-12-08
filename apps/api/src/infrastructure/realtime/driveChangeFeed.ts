import type pg from 'pg';
import { z } from 'zod';

import { driveChangeSchema, userIdSchema, type UserId } from '@archeion/shared';

import type { DriveChangeFeed, DriveStreamListener, Unsubscribe } from '../../application/events/driveChangeFeed';
import type { FailureLog } from '../../application/shared/failureLog';
import { NOTIFY_CHANNEL } from '../../constants/archeion';
import { listenToChannel, type ChannelListener, type ChannelListenerInput } from '../database/channelListener';
import { createDriveChangeHub } from './driveChangeHub';

export type DriveChangeFeedInput = {
	readonly pool: pg.Pool;
	readonly failureLog: FailureLog;
	readonly maxStreamsPerOwner: number;
	readonly relistenDelayMs: number;
};

// What the changes channel carries (`notifyChange`).
const ownerChangeSchema = z.object({ ownerId: userIdSchema, change: driveChangeSchema });

/**
 * The changes to each owner's drive, heard from the database channel the transactions tell at their
 * commit. It starts listening with the first stream, so a process that never serves one (a script)
 * holds no connection; each time it starts, the streams open hear a resync, since what was said
 * before went unheard.
 */
export function createDriveChangeFeed({ pool, failureLog, maxStreamsPerOwner, relistenDelayMs }: DriveChangeFeedInput): DriveChangeFeed {
	const hub = createDriveChangeHub(maxStreamsPerOwner);
	let listener: ChannelListener | null = null;

	function subscribe(ownerId: UserId, streamListener: DriveStreamListener): Unsubscribe | null {
		const unsubscribe = hub.subscribe(ownerId, streamListener);

		if (unsubscribe !== null && listener === null) {
			listener = startListening();
		}

		return unsubscribe;
	}

	function startListening(): ChannelListener {
		const input: ChannelListenerInput = {
			pool,
			channel: NOTIFY_CHANNEL.changes,
			onNotification: publish,
			onListening: hub.resyncAll,
			failureLog,
			relistenDelayMs,
		};

		return listenToChannel(input);
	}

	function publish(payload: string): void {
		const parsed = ownerChangeSchema.safeParse(parseJson(payload));

		if (!parsed.success) {
			failureLog.warn({ channel: NOTIFY_CHANNEL.changes }, 'heard a change it cannot read; ignored');

			return;
		}

		hub.publish(parsed.data.ownerId, parsed.data.change);
	}

	function close(): void {
		listener?.close();
		listener = null;
	}

	return { subscribe, close };
}

function parseJson(payload: string): unknown {
	try {
		return JSON.parse(payload);
	} catch {
		// Not JSON: the schema refuses it as it would any other shape.
		return null;
	}
}
