import { z } from 'zod';

export type PageQuery = z.output<typeof pageQuerySchema>;

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;
const MAX_CURSOR_LENGTH = 512;

export const pageQuerySchema = z.object({
	cursor: z.string().min(1).max(MAX_CURSOR_LENGTH).optional(),
	limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});
