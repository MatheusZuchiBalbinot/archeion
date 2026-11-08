import { MS_PER_DAY, type UserId } from '@archeion/shared';

import { dueWindowOf } from '../documents/dueWindow';
import type { Clock } from '../shared/clock';
import type { NotificationReads } from './notificationReads';
import { buildNotifications, DUE_NOTICE_DAYS, EXPIRING_NOTICE_MS, type Notification } from './notifications';
import type { NotificationState } from './notificationState';

export type ListNotificationsDependencies = {
	readonly views: NotificationReads;
	readonly state: NotificationState;
	readonly clock: Clock;
};

export type NotificationList = {
	readonly items: ReadonlyArray<Notification>;
	readonly unreadCount: number;
};

export type ListNotificationsInput = {
	readonly ownerId: UserId;
};

export type ListNotifications = (input: ListNotificationsInput) => Promise<NotificationList>;

// What happened in the last week is still worth telling; older is in the activity page.
const RECENT_MS = 7 * MS_PER_DAY;
// Each kind of notice keeps a short list: a panel, not a log.
const NOTICES_PER_KIND = 10;

export function buildListNotifications({ views, state, clock }: ListNotificationsDependencies): ListNotifications {
	return async function listNotifications({ ownerId }: ListNotificationsInput): Promise<NotificationList> {
		const now = clock().getTime();
		const since = new Date(now - RECENT_MS);
		const endsBefore = new Date(now + EXPIRING_NOTICE_MS);
		const dueWindow = dueWindowOf(new Date(now), DUE_NOTICE_DAYS);
		const [openings, received, albums, expiring, endingUploads, dueDocuments, seenAt] = await Promise.all([
			views.listLinkOpenings(ownerId, since, NOTICES_PER_KIND),
			views.listFilesReceived(ownerId, since, NOTICES_PER_KIND),
			views.listAlbumOpenings(ownerId, since, NOTICES_PER_KIND),
			views.listExpiringLinks(ownerId, endsBefore, NOTICES_PER_KIND),
			views.listEndingUploadLinks(ownerId, endsBefore, NOTICES_PER_KIND),
			views.listDueDocuments(ownerId, dueWindow.from, dueWindow.to, NOTICES_PER_KIND),
			state.seenAt(ownerId),
		]);
		const items = buildNotifications({ openings, received, albums, expiring, endingUploads, dueDocuments, seenAt });

		return { items, unreadCount: items.filter((item) => item.isUnread).length };
	};
}
