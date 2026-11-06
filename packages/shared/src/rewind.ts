import { z } from 'zod';

import { nodeKindSchema } from './folders';
import { nodeIdSchema, trashBatchIdSchema } from './ids';
import { TRASH_RETENTION_DAYS } from './limits';

export type RewindPlan = z.infer<typeof rewindPlanSchema>;

export type RewindResult = z.infer<typeof rewindResultSchema>;

// As far back as the trash keeps things: past it, what was deleted is gone for good.
export const MAX_REWIND_DAYS = TRASH_RETENTION_DAYS;
// Each kind of change a rewind makes at once: a folder with more takes another run.
export const MAX_REWIND_ITEMS = 200;

export const rewindQuerySchema = z.object({ at: z.iso.datetime() });

// Every item a plan can hold: each kind of change has its own cap.
export const MAX_REWIND_PLAN_ITEMS = 3 * MAX_REWIND_ITEMS;

// The ids of the plan the person confirmed: the rewind changes those and nothing else, however the
// folder changed since.
export const rewindItemIdsSchema = z.array(nodeIdSchema).min(1).max(MAX_REWIND_PLAN_ITEMS);

export const rewindRequestSchema = z.object({ at: z.iso.datetime(), itemIds: rewindItemIdsSchema });

const rewindItemSchema = z.object({ id: nodeIdSchema, name: z.string(), kind: nodeKindSchema });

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

export type RewindJobId = z.infer<typeof rewindJobIdSchema>;

export type RewindJob = z.infer<typeof rewindJobSchema>;

// A confirmed rewind runs in the background: many items take many steps. As a tuple too: the
// database's check is built from it.
export const REWIND_JOB_STATUSES = ['pending', 'running', 'done', 'failed'] as const;

export const rewindJobIdSchema = z.uuid().brand<'RewindJobId'>();

export const rewindJobStartedSchema = z.object({ jobId: rewindJobIdSchema });

export const rewindJobParamsSchema = z.object({ jobId: rewindJobIdSchema });

export const rewindJobSchema = z.discriminatedUnion('status', [
	z.object({ status: z.literal('pending') }),
	z.object({ status: z.literal('running') }),
	z.object({ status: z.literal('done'), result: rewindResultSchema }),
	z.object({ status: z.literal('failed') }),
]);
