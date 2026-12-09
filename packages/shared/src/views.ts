import { z } from 'zod';

import { itemTypeSchema } from './fileCategories';
import { nodeSchema } from './folders';
import { nodeIdSchema } from './ids';
import { pageQuerySchema } from './pagination';

export type NodeLocation = z.infer<typeof nodeLocationSchema>;

export type LocatedNode = z.infer<typeof locatedNodeSchema>;

export type LocatedNodePage = z.infer<typeof locatedNodePageSchema>;

// The folder an item sits in, so a view that mixes folders (favorites, recent, search) can say where.
export const nodeLocationSchema = z.object({ id: nodeIdSchema, name: z.string(), isRoot: z.boolean() });

export const locatedNodeSchema = z.object({
	node: nodeSchema,
	location: nodeLocationSchema,
	// When the last of its active share links expires, or null when it has none.
	sharedUntil: z.iso.datetime().nullable(),
});

export const locatedNodePageSchema = z.object({ items: z.array(locatedNodeSchema), nextCursor: z.string().nullable() });

export type ItemTypeCounts = z.infer<typeof itemTypeCountsSchema>;

export const viewQuerySchema = pageQuerySchema.extend({ type: itemTypeSchema.optional() });

// How many items of each kind a view holds over every page, whatever kind it is narrowed to: the
// counts its filter shows beside each kind.
export const itemTypeCountsSchema = z.object({ counts: z.record(itemTypeSchema, z.number().int().nonnegative()) });
