import { z } from 'zod';

// Branded so that one kind of id cannot be passed where another is expected.
export type UserId = z.infer<typeof userIdSchema>;

export type NodeId = z.infer<typeof nodeIdSchema>;

export type TrashBatchId = z.infer<typeof trashBatchIdSchema>;

export type FileVersionId = z.infer<typeof fileVersionIdSchema>;

export const userIdSchema = z.uuid().brand<'UserId'>();

export const nodeIdSchema = z.uuid().brand<'NodeId'>();

// One "move to trash": the item and its whole subtree, restored or deleted together.
export const trashBatchIdSchema = z.uuid().brand<'TrashBatchId'>();

// An earlier content of a file, kept when a new one replaced it.
export const fileVersionIdSchema = z.uuid().brand<'FileVersionId'>();
