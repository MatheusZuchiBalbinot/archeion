import type { UserId } from '@archeion/shared';

/**
 * When the person last opened their notifications, the line between what is new and what is not.
 */
export interface NotificationState {
	// Null until they open them once.
	seenAt(ownerId: UserId): Promise<Date | null>;
	markSeen(ownerId: UserId): Promise<void>;
}
