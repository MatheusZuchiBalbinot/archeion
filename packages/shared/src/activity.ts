import { z } from 'zod';

import { nodeIdSchema } from './ids';
import { literalsOf } from './literals';
import { pageQuerySchema } from './pagination';
import { locatedNodeSchema, nodeLocationSchema } from './views';

export type NodeActivity = z.infer<typeof nodeActivitySchema>;

export type NodeEventDto = z.infer<typeof nodeEventSchema>;

export type NodeEventKind = z.infer<typeof nodeEventKindSchema>;

export type ActivityKind = z.infer<typeof activityKindSchema>;

export type ActivityFilter = z.infer<typeof activityFilterSchema>;

// "viewed" and "downloaded" are the owner's own opening of a file; "link_opened" and "received" come through links,
// whose people are never known. A tuple: the database's enum is built from the same list.
export const NODE_EVENT_KINDS = [
	'created',
	'renamed',
	'moved',
	'restored',
	'shared',
	'updated',
	'viewed',
	'downloaded',
	'link_opened',
	'unshared',
	'received',
	'trashed',
	'rewound',
] as const;

export const nodeEventKindSchema = z.enum(NODE_EVENT_KINDS);

export const NODE_EVENT_KIND = literalsOf(NODE_EVENT_KINDS);

export const activityKindSchema = z.enum(['changes', 'access', 'sharing']);

export const ACTIVITY_KIND_EVENTS: Readonly<Record<ActivityKind, ReadonlyArray<NodeEventKind>>> = {
	changes: ['created', 'renamed', 'moved', 'updated', 'restored', 'trashed', 'rewound'],
	access: ['viewed', 'downloaded', 'link_opened'],
	sharing: ['shared', 'unshared', 'received'],
};

// The activity page shows one of the groups above or a single kind of event; their names never meet.
export const activityFilterSchema = z.union([activityKindSchema, nodeEventKindSchema]);

export const activityQuerySchema = pageQuerySchema
	.extend({ kind: activityFilterSchema.optional(), folderId: nodeIdSchema.optional(), nodeId: nodeIdSchema.optional() })
	.refine((query) => query.folderId === undefined || query.nodeId === undefined, {
		message: 'A folder or an item, not both',
	});

export type FileAccessKind = z.infer<typeof fileAccessKindSchema>;

export function groupOfEvent(event: NodeEventKind): ActivityKind {
	const group = activityKindSchema.options.find((candidate) => ACTIVITY_KIND_EVENTS[candidate].includes(event));

	if (group === undefined) {
		throw new Error(`The event ${event} is in no group of the activity page`);
	}

	return group;
}

export function eventKindsOf(filter: ActivityFilter): ReadonlyArray<NodeEventKind> {
	const group = activityKindSchema.safeParse(filter);

	return group.success ? ACTIVITY_KIND_EVENTS[group.data] : [nodeEventKindSchema.parse(filter)];
}

// What the owner tells the API about a file it cannot see being opened: the bytes go straight
// from storage to the browser.
const fileAccessKindSchema = z.enum(['viewed', 'downloaded']);

export const FILE_ACCESS_KIND = literalsOf(fileAccessKindSchema.options);

export const fileAccessBodySchema = z.object({ kind: fileAccessKindSchema });

const nodeEventSchema = z.object({
	kind: nodeEventKindSchema,
	at: z.iso.datetime(),
	// The name it got, for "created", "renamed" and "received".
	name: z.string().nullable(),
	// Where it went, for "moved"; null when that folder is gone.
	folder: nodeLocationSchema.nullable(),
	// The moment a folder was taken back to, for "rewound".
	rewoundTo: z.iso.datetime().nullable(),
});

// Newest first, the last few only.
export const nodeActivitySchema = z.object({ items: z.array(nodeEventSchema) });

export type DriveEvent = z.infer<typeof driveEventSchema>;

export type DriveActivityPage = z.infer<typeof driveActivityPageSchema>;

// Something that happened in the drive, with the item it happened to as it is now.
const driveEventSchema = z.object({ id: z.uuid(), event: nodeEventSchema, item: locatedNodeSchema });

// Newest first, a page at a time; items in the trash are left out.
export const driveActivityPageSchema = z.object({
	items: z.array(driveEventSchema),
	nextCursor: z.string().nullable(),
});
