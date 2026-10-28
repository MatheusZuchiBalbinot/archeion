import { z } from 'zod';

export type HealthResponse = z.infer<typeof healthResponseSchema>;

// `degraded` when a dependency the API needs (the database) does not answer.
export const healthResponseSchema = z.object({ status: z.enum(['ok', 'degraded']), version: z.string() });
