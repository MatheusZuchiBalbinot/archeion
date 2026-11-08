import { z } from 'zod';

import { collectionIdSchema } from './collections';
import type { Literals } from './literals';
import { locatedNodeSchema, nodeLocationSchema } from './views';

export type Notification = z.infer<typeof notificationSchema>;

export type NotificationList = z.infer<typeof notificationListSchema>;

// What the drive has to tell its owner: a file opened through its link (how many times lately), files
// sent into a folder through an upload link, a collection opened as an album (how many times its
// recent links were opened), a link about to stop working. `at` is the last time it
// happened, or when the link ends.
const notificationSchema = z.discriminatedUnion('kind', [
	z.object({
		kind: z.literal('linkOpened'),
		item: locatedNodeSchema,
		count: z.number().int().positive(),
		at: z.iso.datetime(),
		isUnread: z.boolean(),
	}),
	z.object({
		kind: z.literal('filesReceived'),
		folder: nodeLocationSchema,
		count: z.number().int().positive(),
		at: z.iso.datetime(),
		isUnread: z.boolean(),
	}),
	z.object({
		kind: z.literal('albumOpened'),
		collection: z.object({ id: collectionIdSchema, name: z.string() }),
		count: z.number().int().positive(),
		at: z.iso.datetime(),
		isUnread: z.boolean(),
	}),
	// A request for files (an upload link) still open that ends within a day.
	z.object({
		kind: z.literal('uploadLinkEnding'),
		folder: nodeLocationSchema,
		filesReceived: z.number().int().nonnegative(),
		at: z.iso.datetime(),
		isUnread: z.boolean(),
	}),
	z.object({ kind: z.literal('linkExpiring'), item: locatedNodeSchema, at: z.iso.datetime(), isUnread: z.boolean() }),
	// A bill or another document that falls due within a few days; `at` is that day.
	z.object({ kind: z.literal('documentDue'), item: locatedNodeSchema, dueDate: z.iso.date(), at: z.iso.datetime(), isUnread: z.boolean() }),
]);

export const NOTIFICATION_KIND = {
	linkOpened: 'linkOpened',
	filesReceived: 'filesReceived',
	albumOpened: 'albumOpened',
	uploadLinkEnding: 'uploadLinkEnding',
	linkExpiring: 'linkExpiring',
	documentDue: 'documentDue',
} as const satisfies Literals<Notification['kind']>;

export const notificationListSchema = z.object({ items: z.array(notificationSchema), unreadCount: z.number().int().nonnegative() });
