import { z } from 'zod';

// Branded so that one kind of id cannot be passed where another is expected.
export type UserId = z.infer<typeof userIdSchema>;

export type NodeId = z.infer<typeof nodeIdSchema>;

export const userIdSchema = z.uuid().brand<'UserId'>();

export const nodeIdSchema = z.uuid().brand<'NodeId'>();
