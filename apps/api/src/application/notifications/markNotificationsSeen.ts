import type { UserId } from '@archeion/shared';

import type { NotificationState } from './notificationState';

export type MarkNotificationsSeenInput = {
	readonly ownerId: UserId;
};

export type MarkNotificationsSeen = (input: MarkNotificationsSeenInput) => Promise<void>;

// Opening the panel makes what is in it old news; doing it twice changes nothing more.
export function buildMarkNotificationsSeen(state: NotificationState): MarkNotificationsSeen {
	return async function markNotificationsSeen({ ownerId }: MarkNotificationsSeenInput): Promise<void> {
		await state.markSeen(ownerId);
	};
}
