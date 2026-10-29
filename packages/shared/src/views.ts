import { z } from 'zod';

import { nodeSchema } from './folders';
import { nodeIdSchema } from './ids';
import { pageQuerySchema } from './pagination';

export type NodeLocation = z.infer<typeof nodeLocationSchema>;

export type LocatedNode = z.infer<typeof locatedNodeSchema>;

export type LocatedNodePage = z.infer<typeof locatedNodePageSchema>;

export type SearchQuery = z.output<typeof searchQuerySchema>;

export const MAX_SEARCH_LENGTH = 100;

// The folder an item sits in, so a view that mixes folders (favorites, recent, search) can say where.
export const nodeLocationSchema = z.object({ id: nodeIdSchema, name: z.string(), isRoot: z.boolean() });

export const locatedNodeSchema = z.object({
	node: nodeSchema,
	location: nodeLocationSchema,
	// When the last of its active share links expires, or null when it has none.
	sharedUntil: z.iso.datetime().nullable(),
});

export const locatedNodePageSchema = z.object({ items: z.array(locatedNodeSchema), nextCursor: z.string().nullable() });

export const searchQuerySchema = pageQuerySchema.extend({ q: z.string().trim().min(1).max(MAX_SEARCH_LENGTH) });
