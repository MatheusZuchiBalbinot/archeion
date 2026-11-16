import { z } from 'zod';

import { itemTypeSchema } from './fileCategories';
import { nodeSchema } from './folders';
import { nodeIdSchema } from './ids';
import { literalsOf } from './literals';
import { pageQuerySchema } from './pagination';
import { downloadLinkSchema } from './uploads';

export type NodeLocation = z.infer<typeof nodeLocationSchema>;

export type LocatedNode = z.infer<typeof locatedNodeSchema>;

export type LocatedNodePage = z.infer<typeof locatedNodePageSchema>;

export type SearchType = z.infer<typeof searchTypeSchema>;

export type SearchScope = z.infer<typeof searchScopeSchema>;

export const MAX_SEARCH_LENGTH = 100;

// The folder an item sits in, so a view that mixes folders (favorites, recent, search) can say where.
export const nodeLocationSchema = z.object({ id: nodeIdSchema, name: z.string(), isRoot: z.boolean() });

export const locatedNodeSchema = z.object({
	node: nodeSchema,
	location: nodeLocationSchema,
	// When the last of its active share links expires, or null when it has none.
	sharedUntil: z.iso.datetime().nullable(),
});

export const locatedNodePageSchema = z.object({ items: z.array(locatedNodeSchema), nextCursor: z.string().nullable() });

export type ItemTypeCounts = z.infer<typeof itemTypeCountsSchema>;

// A view across folders (favorites, recent, shared), narrowed to a kind of item as a folder is.
export const viewQuerySchema = pageQuerySchema.extend({ type: itemTypeSchema.optional() });

// How many items of each kind a view holds over every page, whatever kind it is narrowed to: the
// counts its filter shows beside each kind.
export const itemTypeCountsSchema = z.object({ counts: z.record(itemTypeSchema, z.number().int().nonnegative()) });

export type SizeRange = z.infer<typeof sizeRangeSchema>;

// Sizes as people think of them: a document, a few photos, a video or an archive.
export const sizeRangeSchema = z.enum(['small', 'medium', 'large']);

// Bytes, from (inclusive) and up to (exclusive); null for no bound.
export const SIZE_RANGES: Readonly<Record<SizeRange, { readonly from: number; readonly upTo: number | null }>> = {
	small: { from: 0, upTo: 1_000_000 },
	medium: { from: 1_000_000, upTo: 10_000_000 },
	large: { from: 10_000_000, upTo: null },
};

// What a search can be narrowed to: folders, or files of one kind.
export const searchTypeSchema = itemTypeSchema;

// Where a search looks: the whole drive, a folder with everything under it, the files shared by
// link, or the favorites.
export const searchScopeSchema = z.enum(['everywhere', 'folder', 'shared', 'starred']);

export const SEARCH_SCOPE = literalsOf(searchScopeSchema.options);

const scopeFields = { scope: searchScopeSchema.optional(), folderId: nodeIdSchema.optional() };

// A search in a folder names it; no other scope takes one.
function isScopeComplete(query: { readonly scope?: SearchScope | undefined; readonly folderId?: string | undefined }): boolean {
	return (query.scope === SEARCH_SCOPE.folder) === (query.folderId !== undefined);
}

const SCOPE_MESSAGE = { message: 'A folder search names its folder, and only it' };

// What the search by name and the search inside files are both narrowed to.
const narrowingFields = {
	type: searchTypeSchema.optional(),
	// Only what changed since then.
	modifiedSince: z.iso.datetime().optional(),
	// Only files of this size (SIZE_RANGES); folders have none.
	size: sizeRangeSchema.optional(),
};

export const searchQuerySchema = pageQuerySchema
	.extend({ q: z.string().trim().min(1).max(MAX_SEARCH_LENGTH), ...narrowingFields, ...scopeFields })
	.refine(isScopeComplete, SCOPE_MESSAGE);

export type NodeActivity = z.infer<typeof nodeActivitySchema>;

export type NodeEventDto = z.infer<typeof nodeEventSchema>;

export type NodeEventKind = z.infer<typeof nodeEventKindSchema>;

export type ActivityKind = z.infer<typeof activityKindSchema>;

export type ActivityFilter = z.infer<typeof activityFilterSchema>;

// What can happen to an item. "viewed" and "downloaded" are the owner's own opening of a file;
// "link_opened" is someone without an account getting it through a share link, and "received" a file
// sent through an upload link. The person behind a link is never known: links are anonymous.
// As a tuple too: the database's enum is built from the same list.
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

// The activity page's filter: what changed, who opened what, and the links.
export const activityKindSchema = z.enum(['changes', 'access', 'sharing']);

export const ACTIVITY_KIND_EVENTS: Readonly<Record<ActivityKind, ReadonlyArray<NodeEventKind>>> = {
	changes: ['created', 'renamed', 'moved', 'updated', 'restored', 'trashed', 'rewound'],
	access: ['viewed', 'downloaded', 'link_opened'],
	sharing: ['shared', 'unshared', 'received'],
};

// The activity page shows one of the groups above or a single kind of event; their names never meet.
export const activityFilterSchema = z.union([activityKindSchema, nodeEventKindSchema]);

// Over the whole drive, or only inside a folder (everything under it too), or about one item.
export const activityQuerySchema = pageQuerySchema
	.extend({ kind: activityFilterSchema.optional(), folderId: nodeIdSchema.optional(), nodeId: nodeIdSchema.optional() })
	.refine((query) => query.folderId === undefined || query.nodeId === undefined, { message: 'A folder or an item, not both' });

export type FileAccessKind = z.infer<typeof fileAccessKindSchema>;

/**
 * The group a kind of event belongs to.
 */
export function groupOfEvent(event: NodeEventKind): ActivityKind {
	const group = activityKindSchema.options.find((candidate) => ACTIVITY_KIND_EVENTS[candidate].includes(event));

	if (group === undefined) {
		throw new Error(`The event ${event} is in no group of the activity page`);
	}

	return group;
}

/**
 * The kinds of event a filter of the activity page keeps: a group's, or the one it names.
 */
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

export type StorageInsights = z.infer<typeof storageInsightsSchema>;

export type FolderSpace = z.infer<typeof folderSpaceSchema>;

export type StorageTotals = z.infer<typeof storageTotalsSchema>;

// The space under one folder at the root, its subfolders included; the root's own files are the
// entry without a folder.
const folderSpaceSchema = z.object({ folder: nodeLocationSchema.nullable(), bytes: z.number().int().nonnegative() });

// Over the whole drive, where the lists stop at a few: what deleting the extra copies would free
// (every file of a group of copies but one), and what has not changed in STALE_FILE_DAYS.
const storageTotalsSchema = z.object({
	copiesBytes: z.number().int().nonnegative(),
	copiesFiles: z.number().int().nonnegative(),
	staleBytes: z.number().int().nonnegative(),
	staleFiles: z.number().int().nonnegative(),
});

// Where the space goes, for the storage page. Short, bounded lists: no pagination.
export const storageInsightsSchema = z.object({
	largest: z.array(locatedNodeSchema),
	// Files not changed for a long while (STALE_FILE_DAYS), largest first.
	stale: z.array(locatedNodeSchema),
	// Files sharing a name and a size: likely the same file kept twice, largest first.
	duplicates: z.array(z.object({ items: z.array(locatedNodeSchema) })),
	// Files whose current content the indexer could not read (a scanned PDF, a damaged file): out
	// of the search by content and of what the assistant reads. Largest first.
	unreadable: z.array(locatedNodeSchema),
	byFolder: z.array(folderSpaceSchema),
	totals: storageTotalsSchema,
});

// After this long without a change, a file shows among the ones to look at again.
export const STALE_FILE_DAYS = 180;

export type DriveEvent = z.infer<typeof driveEventSchema>;

export type DriveActivityPage = z.infer<typeof driveActivityPageSchema>;

// Something that happened in the drive, with the item it happened to as it is now.
const driveEventSchema = z.object({ id: z.uuid(), event: nodeEventSchema, item: locatedNodeSchema });

// Newest first, a page at a time; items in the trash are left out.
export const driveActivityPageSchema = z.object({ items: z.array(driveEventSchema), nextCursor: z.string().nullable() });

export type HighlightPart = z.infer<typeof highlightPartSchema>;

export type ContentMatchDto = z.infer<typeof contentMatchSchema>;

export type ContentSearchResult = z.infer<typeof contentSearchResultSchema>;

// A piece of a snippet: what matched, or the words around it. Drawn as elements, never as HTML.
const highlightPartSchema = z.object({ text: z.string(), isMatch: z.boolean() });

// What a person types into a search box.
const searchTextSchema = z.string().trim().min(1).max(MAX_SEARCH_LENGTH);

export const contentSearchQuerySchema = z.object({ q: searchTextSchema, ...narrowingFields, ...scopeFields }).refine(isScopeComplete, SCOPE_MESSAGE);

// Names close to what was typed, for "did you mean": its own contract, though it reads the same text.
export const similarNamesQuerySchema = z.object({ q: searchTextSchema });

// A file whose text matches the search, with a few words around where it does.
const contentMatchSchema = z.object({ item: locatedNodeSchema, snippet: z.array(highlightPartSchema) });

// The best matches only, a short list: refining the words beats paging through text matches.
export const contentSearchResultSchema = z.object({ items: z.array(contentMatchSchema) });

export type SimilarNames = z.infer<typeof similarNamesSchema>;

// Names close to the search without containing it (a typo, a missing accent), closest first: what
// the name search could not find.
export const similarNamesSchema = z.object({ items: z.array(locatedNodeSchema) });

export type PhotoDto = z.infer<typeof photoSchema>;

export type PhotoPage = z.infer<typeof photoPageSchema>;

// An image of the drive, with the date it was taken when its EXIF says so and the short-lived link
// its thumbnail is drawn from. `takenAt` is the camera's clock written as UTC (EXIF keeps no zone):
// read its UTC day and time, never convert it to another zone.
const photoSchema = z.object({ item: locatedNodeSchema, takenAt: z.iso.datetime().nullable(), image: downloadLinkSchema.nullable() });

// Newest first by the date taken (or, without one, the date it was uploaded), a page at a time.
export const photoPageSchema = z.object({ items: z.array(photoSchema), nextCursor: z.string().nullable() });
