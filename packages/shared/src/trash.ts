import { z } from 'zod';

import { itemTypeSchema } from './fileCategories';
import { nodeKindSchema, nodeSchema } from './folders';
import { nodeIdSchema, trashBatchIdSchema } from './ids';
import { MAX_BULK_ITEMS } from './limits';
import { literalsOf } from './literals';
import { pageQuerySchema } from './pagination';
import { MAX_SEARCH_LENGTH, nodeLocationSchema } from './views';

export type TrashEntry = z.infer<typeof trashEntrySchema>;

export type TrashPage = z.infer<typeof trashPageSchema>;

export type TrashSort = z.infer<typeof trashSortSchema>;

export type RestoreResolution = z.infer<typeof restoreResolutionSchema>;

export type RestoreRequest = z.input<typeof restoreRequestSchema>;

export type RestoreConflict = z.infer<typeof restoreConflictSchema>;

export type DeleteFromTrashRequest = z.input<typeof deleteFromTrashRequestSchema>;

export type TrashedNodeResponse = z.infer<typeof trashedNodeResponseSchema>;

export type TrashedNodesResponse = z.infer<typeof trashedNodesResponseSchema>;

export type EmptyTrashResponse = z.infer<typeof emptyTrashResponseSchema>;

// The item the person trashed; what was inside it comes back with it.
export const trashEntrySchema = z.object({
	batchId: trashBatchIdSchema,
	node: nodeSchema,
	trashedAt: z.iso.datetime(),
	// What it holds in the trash: a file's size, a folder's with everything trashed with it.
	sizeBytes: z.number().int().nonnegative(),
	// The folder it was in, where it goes back to; null when that folder is gone or in the trash too.
	origin: nodeLocationSchema.nullable(),
});

// Most recently trashed first; the next to be deleted for good first; the largest first.
export const trashSortSchema = z.enum(['recent', 'expiring', 'largest']);

export const TRASH_SORT = literalsOf(trashSortSchema.options);

const trashFilterFields = {
	q: z.string().trim().min(1).max(MAX_SEARCH_LENGTH).optional(),
	// The kind of the item the person trashed, not of what was inside it.
	type: itemTypeSchema.optional(),
};

// The trash's own filters, part of the name and the kind of what was trashed, and its order.
export const trashQuerySchema = pageQuerySchema.extend({ ...trashFilterFields, sort: trashSortSchema.default('recent') });

// The counts by kind follow the name typed, and not the kind picked.
export const trashTypesQuerySchema = z.object({ q: trashFilterFields.q });

// Most recently trashed first.
export const trashPageSchema = z.object({ items: z.array(trashEntrySchema), nextCursor: z.string().nullable() });

// The links that going to the trash ended, and that a restore does not bring back.
const revokedLinkCountSchema = z.number().int().nonnegative();

export const trashedNodeResponseSchema = z.object({ batchId: trashBatchIdSchema, revokedLinkCount: revokedLinkCountSchema });

// What to do when the name is taken in the destination: take the first free "name (2)", or send
// the item that holds the name to the trash.
const restoreResolutionSchema = z.enum(['rename', 'overwrite']);

export const RESTORE_RESOLUTION = literalsOf(restoreResolutionSchema.options);

export const restoreRequestSchema = z.object({
	items: z
		.array(z.object({ batchId: trashBatchIdSchema, resolution: restoreResolutionSchema.optional() }))
		.min(1)
		.max(MAX_BULK_ITEMS),
});

export const restoreResponseSchema = z.object({ items: z.array(nodeSchema), revokedLinkCount: revokedLinkCountSchema });

// Sent as the `details` of a `restore_conflict` error: nothing was restored.
export const restoreConflictSchema = z.object({
	batchId: trashBatchIdSchema,
	name: z.string(),
	kind: nodeKindSchema,
	destination: nodeLocationSchema,
	existing: z.object({ id: nodeIdSchema, kind: nodeKindSchema }),
});

export const restoreConflictDetailsSchema = z.object({ conflicts: z.array(restoreConflictSchema) });

export const emptyTrashResponseSchema = z.object({ removedItems: z.number().int().nonnegative() });

// Some of what is in the trash, deleted for good; the rest stays. As many as one restore carries.
export const deleteFromTrashRequestSchema = z.object({ batchIds: z.array(trashBatchIdSchema).min(1).max(MAX_BULK_ITEMS) });

// Several items to the trash at once, all or none: each its own batch, restored on its own.
export const trashNodesRequestSchema = z.object({ nodeIds: z.array(nodeIdSchema).min(1).max(MAX_BULK_ITEMS) });

// In the order the items were sent.
export const trashedNodesResponseSchema = z.object({ batchIds: z.array(trashBatchIdSchema), revokedLinkCount: revokedLinkCountSchema });
