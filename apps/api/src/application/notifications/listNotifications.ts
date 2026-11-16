import { MS_PER_DAY, type UserId } from '@archeion/shared';

import { dueWindowOf } from '../documents/dueWindow';
import type { Clock } from '../shared/clock';
import type { NotificationReads } from './notificationReads';
import { buildNotifications, DUE_NOTICE_DAYS, EXPIRING_NOTICE_MS, type Notification } from './notifications';

export type ListNotificationsDependencies = {
	readonly views: NotificationReads;
	readonly clock: Clock;
};

export type NotificationList = {
	readonly items: ReadonlyArray<Notification>;
};

export type ListNotificationsInput = {
	readonly ownerId: UserId;
};

export type ListNotifications = (input: ListNotificationsInput) => Promise<NotificationList>;

export type NotificationQuery = {
	readonly ownerId: UserId;
	// What happened from this moment on.
	readonly since: Date;
	readonly now: Date;
};

// What happened in the last week is still worth telling; older is in the activity page.
const RECENT_MS = 7 * MS_PER_DAY;
// Each kind of notice keeps a short list: a panel, not a log.
const NOTICES_PER_KIND = 10;

export function buildListNotifications({ views, clock }: ListNotificationsDependencies): ListNotifications {
	return async function listNotifications({ ownerId }: ListNotificationsInput): Promise<NotificationList> {
		const now = clock();
		const items = await readNotifications(views, { ownerId, since: new Date(now.getTime() - RECENT_MS), now });

		return { items };
	};
}

/**
 * The notices of an owner: what happened since a moment, and what asks for something soon after now.
 */
export async function readNotifications(views: NotificationReads, query: NotificationQuery): Promise<ReadonlyArray<Notification>> {
	const { ownerId, since, now } = query;
	const endsBefore = new Date(now.getTime() + EXPIRING_NOTICE_MS);
	const dueWindow = dueWindowOf(now, DUE_NOTICE_DAYS);
	const [openings, received, albums, expiring, endingUploads, dueDocuments] = await Promise.all([
		views.listLinkOpenings(ownerId, since, NOTICES_PER_KIND),
		views.listFilesReceived(ownerId, since, NOTICES_PER_KIND),
		views.listAlbumOpenings(ownerId, since, NOTICES_PER_KIND),
		views.listExpiringLinks(ownerId, endsBefore, NOTICES_PER_KIND),
		views.listEndingUploadLinks(ownerId, endsBefore, NOTICES_PER_KIND),
		views.listDueDocuments(ownerId, dueWindow.from, dueWindow.to, NOTICES_PER_KIND),
	]);

	return buildNotifications({ openings, received, albums, expiring, endingUploads, dueDocuments });
}
