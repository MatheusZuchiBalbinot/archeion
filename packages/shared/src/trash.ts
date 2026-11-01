import { z } from 'zod';

import { nodeSchema } from './folders';
import { nodeIdSchema, trashBatchIdSchema } from './ids';
import { pageQuerySchema } from './pagination';
import { MAX_SEARCH_LENGTH, nodeLocationSchema } from './views';

export type TrashEntry = z.infer<typeof trashEntrySchema>;

export type TrashPage = z.infer<typeof trashPageSchema>;

export type RestoreResolution = z.infer<typeof restoreResolutionSchema>;

export type RestoreRequest = z.input<typeof restoreRequestSchema>;

export type RestoreConflict = z.infer<typeof restoreConflictSchema>;

export type DeleteFromTrashRequest = z.input<typeof deleteFromTrashRequestSchema>;

export const MAX_RESTORE_ITEMS = 100;

// The item the person trashed; what was inside it comes back with it.
export const trashEntrySchema = z.object({
	batchId: trashBatchIdSchema,
	node: nodeSchema,
	trashedAt: z.iso.datetime(),
	// The folder it was in, where it goes back to; null when that folder is gone or in the trash too.
	origin: nodeLocationSchema.nullable(),
});

// The trash's own filter: part of the name of what was trashed.
export const trashQuerySchema = pageQuerySchema.extend({ q: z.string().trim().min(1).max(MAX_SEARCH_LENGTH).optional() });

// Most recently trashed first.
export const trashPageSchema = z.object({ items: z.array(trashEntrySchema), nextCursor: z.string().nullable() });

export const trashedNodeResponseSchema = z.object({ batchId: trashBatchIdSchema });

// What to do when the name is taken in the destination: take the first free "name (2)", or send
// the item that holds the name to the trash.
export const restoreResolutionSchema = z.enum(['rename', 'overwrite']);

export const restoreRequestSchema = z.object({
	items: z
		.array(z.object({ batchId: trashBatchIdSchema, resolution: restoreResolutionSchema.optional() }))
		.min(1)
		.max(MAX_RESTORE_ITEMS),
});

export const restoreResponseSchema = z.object({ items: z.array(nodeSchema) });

// Sent as the `details` of a `restore_conflict` error: nothing was restored.
export const restoreConflictSchema = z.object({
	batchId: trashBatchIdSchema,
	name: z.string(),
	kind: z.enum(['folder', 'file']),
	destination: z.object({ id: nodeIdSchema, name: z.string(), isRoot: z.boolean() }),
	existing: z.object({ id: nodeIdSchema, kind: z.enum(['folder', 'file']) }),
});

export const restoreConflictDetailsSchema = z.object({ conflicts: z.array(restoreConflictSchema) });

export const emptyTrashResponseSchema = z.object({ removedItems: z.number().int().nonnegative() });

// Some of what is in the trash, deleted for good; the rest stays. As many as one restore carries.
export const deleteFromTrashRequestSchema = z.object({ batchIds: z.array(trashBatchIdSchema).min(1).max(MAX_RESTORE_ITEMS) });
