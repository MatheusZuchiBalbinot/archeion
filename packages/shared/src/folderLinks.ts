import { z } from 'zod';

import { NODE_KIND } from './folders';
import { nodeIdSchema } from './ids';
import { pageQuerySchema } from './pagination';
import { MAX_SHARE_LINK_SECONDS, MAX_SHARE_PASSWORD_LENGTH, MIN_SHARE_LINK_SECONDS, sharePasswordSchema, shareTokenSchema } from './shares';
import { downloadLinkSchema } from './uploads';

export type FolderLinkId = z.infer<typeof folderLinkIdSchema>;

export type FolderLinkDto = z.infer<typeof folderLinkSchema>;

export type CreateFolderLinkRequest = z.input<typeof createFolderLinkRequestSchema>;

export type CreatedFolderLink = z.infer<typeof createdFolderLinkSchema>;

export type FolderLinkList = z.infer<typeof folderLinkListSchema>;

export type PublicFolder = z.infer<typeof publicFolderSchema>;

export type FolderBrowseRequest = z.input<typeof folderBrowseRequestSchema>;

export type PublicFolderEntry = z.infer<typeof publicFolderEntrySchema>;

export type FolderBrowse = z.infer<typeof folderBrowseSchema>;

export type FolderLinkDownloadRequest = z.input<typeof folderLinkDownloadRequestSchema>;

export type FolderLinkDownload = z.infer<typeof folderLinkDownloadSchema>;

// Keeps a folder's list of links short enough to show whole.
export const MAX_ACTIVE_FOLDER_LINKS_PER_FOLDER = 10;

// The items of a folder a page of the public listing shows at once.
export const FOLDER_LINK_PAGE_SIZE = 100;

export const folderLinkIdSchema = z.uuid().brand<'FolderLinkId'>();

// A folder shared by link, to look through and download from, never to change: it expires like any
// link, and a password is optional.
export const createFolderLinkRequestSchema = z.object({
	expiresInSeconds: z.number().int().min(MIN_SHARE_LINK_SECONDS).max(MAX_SHARE_LINK_SECONDS),
	password: sharePasswordSchema.nullable().default(null),
});

const folderLinkSchema = z.object({
	id: folderLinkIdSchema,
	folderId: nodeIdSchema,
	createdAt: z.iso.datetime(),
	expiresAt: z.iso.datetime(),
	hasPassword: z.boolean(),
	accessCount: z.number().int().nonnegative(),
	lastAccessedAt: z.iso.datetime().nullable(),
});

// The only response that carries the token: the API keeps only its hash.
export const createdFolderLinkSchema = z.object({ link: folderLinkSchema, token: shareTokenSchema });

export const folderLinkListSchema = z.object({ items: z.array(folderLinkSchema) });

export const folderLinkParamsSchema = z.object({ linkId: folderLinkIdSchema });

// What the public page shows before the folder opens: its name, and whether it asks for a password.
// Behind a password the name stays unsaid too: it says whose the folder is and what for.
export const publicFolderSchema = z.discriminatedUnion('requiresPassword', [
	z.object({ requiresPassword: z.literal(true) }),
	z.object({ requiresPassword: z.literal(false), name: z.string() }),
]);

const linkPasswordSchema = z.string().max(MAX_SHARE_PASSWORD_LENGTH).nullable().default(null);

// A folder of the shared one (null for the shared one itself), a page at a time. The password goes
// with every request: the page keeps no session.
export const folderBrowseRequestSchema = z.object({
	password: linkPasswordSchema,
	folderId: nodeIdSchema.nullable().default(null),
	cursor: pageQuerySchema.shape.cursor,
});

// What anyone with the link sees of an item: its name, and for a file what it is. Nothing of who
// made it, when it was starred or where else it sits.
export const publicFolderEntrySchema = z.discriminatedUnion('kind', [
	z.object({ kind: z.literal(NODE_KIND.folder), id: nodeIdSchema, name: z.string() }),
	z.object({
		kind: z.literal(NODE_KIND.file),
		id: nodeIdSchema,
		name: z.string(),
		sizeBytes: z.number().int().nonnegative(),
		contentType: z.string(),
		updatedAt: z.iso.datetime(),
	}),
]);

const folderPlaceSchema = z.object({ id: nodeIdSchema, name: z.string() });

export const folderBrowseSchema = z.object({
	// From the shared folder down to the one listed, both included: nothing above it shows.
	path: z.array(folderPlaceSchema).min(1),
	items: z.array(publicFolderEntrySchema),
	nextCursor: z.string().nullable(),
});

export const folderLinkDownloadRequestSchema = z.object({ password: linkPasswordSchema, fileId: nodeIdSchema });

export const folderLinkDownloadSchema = z.object({ download: downloadLinkSchema });
