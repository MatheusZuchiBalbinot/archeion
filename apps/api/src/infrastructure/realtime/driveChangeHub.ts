import { DRIVE_STREAM_EVENT, type DriveChange, type UserId } from '@archeion/shared';

import type { DriveStreamListener, DriveStreamMessage, Unsubscribe } from '../../application/events/driveChangeFeed';

export type DriveChangeHub = {
	// Null when the owner already has `maxStreamsPerOwner` open.
	readonly subscribe: (ownerId: UserId, listener: DriveStreamListener) => Unsubscribe | null;
	readonly publish: (ownerId: UserId, change: DriveChange) => void;
	// Every stream fetches everything again: the changes said meanwhile went unheard.
	readonly resyncAll: () => void;
	// The owners with a stream open: an owner leaves the map with their last stream.
	readonly ownerCount: () => number;
};

const RESYNC: DriveStreamMessage = { type: DRIVE_STREAM_EVENT.resync };

/**
 * The streams open in this process, by owner. Each API process keeps its own, all fed by the same
 * database channel.
 */
export function createDriveChangeHub(maxStreamsPerOwner: number): DriveChangeHub {
	const streams = new Map<UserId, Set<DriveStreamListener>>();

	function subscribe(ownerId: UserId, listener: DriveStreamListener): Unsubscribe | null {
		const owned = streams.get(ownerId) ?? new Set<DriveStreamListener>();

		if (owned.size >= maxStreamsPerOwner) {
			return null;
		}

		owned.add(listener);
		streams.set(ownerId, owned);

		return () => unsubscribe(ownerId, listener);
	}

	function unsubscribe(ownerId: UserId, listener: DriveStreamListener): void {
		const owned = streams.get(ownerId);

		if (owned === undefined) {
			return;
		}

		owned.delete(listener);

		if (owned.size === 0) {
			streams.delete(ownerId);
		}
	}

	function publish(ownerId: UserId, change: DriveChange): void {
		const message: DriveStreamMessage = { type: DRIVE_STREAM_EVENT.change, change };

		for (const listener of streams.get(ownerId) ?? []) {
			listener(message);
		}
	}

	function resyncAll(): void {
		for (const owned of streams.values()) {
			for (const listener of owned) {
				listener(RESYNC);
			}
		}
	}

	return { subscribe, publish, resyncAll, ownerCount: () => streams.size };
}
