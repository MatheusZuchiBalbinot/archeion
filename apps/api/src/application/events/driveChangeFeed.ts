import type { DRIVE_STREAM_EVENT, DriveChange, UserId } from '@archeion/shared';

// What an open page hears: a change to its owner's drive, or word that changes may have gone unheard.
export type DriveStreamMessage =
	| { readonly type: typeof DRIVE_STREAM_EVENT.change; readonly change: DriveChange }
	| { readonly type: typeof DRIVE_STREAM_EVENT.resync };

export type DriveStreamListener = (message: DriveStreamMessage) => void;

// Stops a subscription; calling it again does nothing.
export type Unsubscribe = () => void;

/** As they commit. */
export interface DriveChangeFeed {
	// Null when the owner already has the most streams allowed open.
	subscribe(ownerId: UserId, listener: DriveStreamListener): Unsubscribe | null;
	// The app is closing.
	close(): void;
}
