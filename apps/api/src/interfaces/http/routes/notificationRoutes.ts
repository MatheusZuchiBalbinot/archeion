import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import {
	API_PATHS,
	HTTP_STATUS,
	NOTIFICATION_KIND,
	notificationListSchema,
	type Notification as NotificationDto,
	type NotificationList,
} from '@archeion/shared';

import type { ListNotifications } from '../../../application/notifications/listNotifications';
import type { MarkNotificationsSeen } from '../../../application/notifications/markNotificationsSeen';
import type { Notification } from '../../../application/notifications/notifications';
import { assertUnreachable } from '../../../lib/assertUnreachable';
import { toLocatedNodeDto } from '../nodeDto';
import { getCurrentUser } from '../session';

export type NotificationRoutesOptions = {
	readonly listNotifications: ListNotifications;
	readonly markNotificationsSeen: MarkNotificationsSeen;
};

/**
 * What the drive has to tell its owner, and the way to say it was read. Registered inside a session scope.
 */
export async function notificationRoutes(app: FastifyInstance, options: NotificationRoutesOptions): Promise<void> {
	app.get(API_PATHS.notifications, { schema: { response: { 200: notificationListSchema } } }, handleList);
	app.post(API_PATHS.notificationsSeen, handleSeen);

	async function handleList(request: FastifyRequest): Promise<NotificationList> {
		const { id: ownerId } = getCurrentUser(request);
		const list = await options.listNotifications({ ownerId });

		return { items: list.items.map(toNotificationDto), unreadCount: list.unreadCount };
	}

	async function handleSeen(request: FastifyRequest, reply: FastifyReply): Promise<void> {
		const { id: ownerId } = getCurrentUser(request);

		await options.markNotificationsSeen({ ownerId });

		return reply.code(HTTP_STATUS.noContent).send();
	}
}

function toNotificationDto(notice: Notification): NotificationDto {
	const at = notice.at.toISOString();

	switch (notice.kind) {
		case NOTIFICATION_KIND.linkOpened:
			return { kind: notice.kind, item: toLocatedNodeDto(notice.item), count: notice.count, at, isUnread: notice.isUnread };
		case NOTIFICATION_KIND.filesReceived:
			return { kind: notice.kind, folder: notice.folder, count: notice.count, at, isUnread: notice.isUnread };
		case NOTIFICATION_KIND.uploadLinkEnding:
			return { kind: notice.kind, folder: notice.folder, filesReceived: notice.filesReceived, at, isUnread: notice.isUnread };
		case NOTIFICATION_KIND.albumOpened:
			return { kind: notice.kind, collection: notice.collection, count: notice.count, at, isUnread: notice.isUnread };
		case NOTIFICATION_KIND.linkExpiring:
			return { kind: notice.kind, item: toLocatedNodeDto(notice.item), at, isUnread: notice.isUnread };
		case NOTIFICATION_KIND.documentDue:
			return { kind: notice.kind, item: toLocatedNodeDto(notice.item), dueDate: notice.dueDate, at, isUnread: notice.isUnread };
		default:
			return assertUnreachable(notice);
	}
}
