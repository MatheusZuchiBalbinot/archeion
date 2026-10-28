import { z } from 'zod';

export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const healthResponseSchema = z.object({ status: z.literal('ok'), version: z.string() });
