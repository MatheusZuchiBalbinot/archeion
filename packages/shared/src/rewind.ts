import { z } from 'zod';

import { nodeIdSchema, trashBatchIdSchema } from './ids';
import { TRASH_RETENTION_DAYS } from './limits';

export type RewindPlan = z.infer<typeof rewindPlanSchema>;

export type RewindResult = z.infer<typeof rewindResultSchema>;

// As far back as the trash keeps things: past it, what was deleted is gone for good.
export const MAX_REWIND_DAYS = TRASH_RETENTION_DAYS;
// Each kind of change a rewind makes at once: a folder with more takes another run.
export const MAX_REWIND_ITEMS = 200;

export const rewindQuerySchema = z.object({ at: z.iso.datetime() });

export const rewindRequestSchema = z.object({ at: z.iso.datetime() });

const rewindItemSchema = z.object({ id: nodeIdSchema, name: z.string(), kind: z.enum(['folder', 'file']) });

// What going back to a moment would do in a folder and below it: files back to the content they
// had then, items deleted since back from the trash, items made since sent to the trash. Renames
// and moves are not undone.
export const rewindPlanSchema = z.object({
	at: z.iso.datetime(),
	versions: z.array(rewindItemSchema),
	restores: z.array(rewindItemSchema.extend({ batchId: trashBatchIdSchema })),
	removals: z.array(rewindItemSchema),
});

// How many of each went through; a change that no longer fits (a name taken meanwhile) is skipped.
export const rewindResultSchema = z.object({
	versions: z.number().int().nonnegative(),
	restores: z.number().int().nonnegative(),
	removals: z.number().int().nonnegative(),
	skipped: z.number().int().nonnegative(),
});
