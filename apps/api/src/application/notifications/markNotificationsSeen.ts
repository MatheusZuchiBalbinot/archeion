import type { UserId } from '@archeion/shared';

import type { NotificationState } from './notificationState';

export type MarkNotificationsSeen = (input: { readonly ownerId: UserId }) => Promise<void>;

// Opening the panel makes what is in it old news; doing it twice changes nothing more.
export function buildMarkNotificationsSeen(state: NotificationState): MarkNotificationsSeen {
	return async function markNotificationsSeen({ ownerId }): Promise<void> {
		await state.markSeen(ownerId);
	};
}
