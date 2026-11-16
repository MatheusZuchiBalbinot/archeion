import { z } from 'zod';

import { itemTypeSchema } from './fileCategories';
import { nodeIdSchema } from './ids';
import { MAX_BULK_ITEMS } from './limits';
import { literalsOf } from './literals';
import { nodeNameSchema } from './nodeName';
import { pageQuerySchema } from './pagination';

export type FolderDto = z.infer<typeof folderSchema>;

export type FolderColor = z.infer<typeof folderColorSchema>;

export type FileDto = z.infer<typeof fileSchema>;

export type NodeDto = z.infer<typeof nodeSchema>;

export type NodePage = z.infer<typeof nodePageSchema>;

export type FolderPath = z.infer<typeof folderPathSchema>;

// What a client sends, before the API normalizes the name.
export type CreateFolderRequest = z.input<typeof createFolderRequestSchema>;

export type UpdateNodeRequest = z.input<typeof updateNodeRequestSchema>;

export type SortField = z.infer<typeof sortFieldSchema>;

export type SortDirection = z.infer<typeof sortDirectionSchema>;

// An item of the drive is a folder or a file. As a tuple too: the database's enum is built from it.
export const NODE_KINDS = ['folder', 'file'] as const;

export const nodeKindSchema = z.enum(NODE_KINDS);

export const NODE_KIND = literalsOf(NODE_KINDS);

// A file is `pending` from the upload ticket until its content is checked. Only the database keeps it.
export const FILE_STATUSES = ['pending', 'ready'] as const;

// As long as a search: a filter is a few words of a name.
export const MAX_FILTER_LENGTH = 100;

const nodeFields = {
	id: nodeIdSchema,
	parentId: nodeIdSchema.nullable(),
	name: z.string(),
	createdAt: z.iso.datetime(),
	updatedAt: z.iso.datetime(),
	// Starred by its owner, for the Favorites view.
	isStarred: z.boolean(),
};

// The colors a folder can wear, as the known drives offer them; null is the default look.
export const folderColorSchema = z.enum(['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink']);

export const setFolderColorRequestSchema = z.object({ color: folderColorSchema.nullable() });

// The root folder has no parent and an empty name: clients show it under their own label.
export const folderSchema = z.object({ kind: z.literal('folder'), ...nodeFields, color: folderColorSchema.nullable() });

// Only files whose content was checked: a pending upload never shows up in a listing.
export const fileSchema = z.object({ kind: z.literal('file'), ...nodeFields, sizeBytes: z.number().int().nonnegative(), contentType: z.string() });

export const nodeSchema = z.discriminatedUnion('kind', [folderSchema, fileSchema]);

export const sortFieldSchema = z.enum(['name', 'modified', 'size']);

export const sortDirectionSchema = z.enum(['asc', 'desc']);

export const SORT_DIRECTION = literalsOf(sortDirectionSchema.options);

// The order of a folder's listing, and what it is narrowed to: part of the name, a kind of item.
// Folders always come first, then the field asked for (by name unless told otherwise), name and id
// breaking ties.
export const childrenQuerySchema = pageQuerySchema.extend({
	sort: sortFieldSchema.default('name'),
	direction: sortDirectionSchema.default('asc'),
	q: z.string().trim().min(1).max(MAX_FILTER_LENGTH).optional(),
	type: itemTypeSchema.optional(),
});

// A folder's items, a page at a time, with how many items each folder of the page holds itself
// (its subfolders' not counted): an empty folder shows as such without opening it.
export const nodePageSchema = z.object({
	items: z.array(nodeSchema),
	nextCursor: z.string().nullable(),
	childCounts: z.record(z.string(), z.number().int().nonnegative()),
});

// From the root down to the folder itself.
export const folderPathSchema = z.object({ items: z.array(folderSchema) });

export const folderParamsSchema = z.object({ folderId: nodeIdSchema });

export const nodeParamsSchema = z.object({ nodeId: nodeIdSchema });

export const createFolderRequestSchema = z.object({ parentId: nodeIdSchema, name: nodeNameSchema });

export type StartWithSamplesRequest = z.input<typeof startWithSamplesRequestSchema>;

// The folder the samples go in, named in the person's language.
export const startWithSamplesRequestSchema = z.object({ folderName: nodeNameSchema });

// Several items into one folder at once, all or none.
export const moveNodesRequestSchema = z.object({ nodeIds: z.array(nodeIdSchema).min(1).max(MAX_BULK_ITEMS), parentId: nodeIdSchema });

export type MoveNodesRequest = z.input<typeof moveNodesRequestSchema>;

// The items as they are after the move, in the order they were sent.
export const movedNodesResponseSchema = z.object({ items: z.array(nodeSchema) });

// Stars or unstars several items at once, all or none.
export const starNodesRequestSchema = z.object({ nodeIds: z.array(nodeIdSchema).min(1).max(MAX_BULK_ITEMS), isStarred: z.boolean() });

export type StarNodesRequest = z.input<typeof starNodesRequestSchema>;

// The items as they are after the change, once each.
export const starredNodesResponseSchema = z.object({ items: z.array(nodeSchema) });

export type StarredNodesResponse = z.infer<typeof starredNodesResponseSchema>;

// Renames and/or moves a folder or a file.
export const updateNodeRequestSchema = z
	.object({ name: nodeNameSchema.optional(), parentId: nodeIdSchema.optional() })
	.refine(hasSomeChange, { message: 'Send a new name, a new parent or both' });

function hasSomeChange(request: { name?: string; parentId?: string }): boolean {
	return request.name !== undefined || request.parentId !== undefined;
}
