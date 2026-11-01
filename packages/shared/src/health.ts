import { z } from 'zod';

export type HealthResponse = z.infer<typeof healthResponseSchema>;

export type ClientErrorReport = z.input<typeof clientErrorReportSchema>;

// `degraded` when a dependency the API needs (the database) does not answer.
export const healthResponseSchema = z.object({ status: z.enum(['ok', 'degraded']), version: z.string() });

// What the browser tells of a screen that broke: the error's name and message, cut short. Never the
// address, which can carry a link's token.
export const MAX_CLIENT_ERROR_MESSAGE = 300;

export const clientErrorReportSchema = z.object({ message: z.string().trim().min(1).max(MAX_CLIENT_ERROR_MESSAGE) });
