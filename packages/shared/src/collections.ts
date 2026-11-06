import { z } from 'zod';

import { nodeIdSchema } from './ids';
import { literalsOf } from './literals';

export type CollectionId = z.infer<typeof collectionIdSchema>;

export type CollectionDto = z.infer<typeof collectionSchema>;

export type CollectionList = z.infer<typeof collectionListSchema>;

export type CollectionRequest = z.input<typeof collectionRequestSchema>;

// A shelf, not a second drive: enough for the themes that cut across folders.
export const MAX_COLLECTIONS = 50;
// Each collection stays a list one can read through.
export const MAX_COLLECTION_ITEMS = 500;
export const MAX_COLLECTION_NAME_LENGTH = 100;
export const MAX_COLLECTION_DESCRIPTION_LENGTH = 500;

export const collectionIdSchema = z.uuid().brand<'CollectionId'>();

// Making one and editing one take the same: a name, and a description that an empty text clears.
export const collectionRequestSchema = z.object({
	name: z.string().trim().min(1).max(MAX_COLLECTION_NAME_LENGTH),
	description: z
		.string()
		.trim()
		.max(MAX_COLLECTION_DESCRIPTION_LENGTH)
		.nullable()
		.default(null)
		.transform((text) => (text === '' ? null : text)),
});

// Files and folders from anywhere in the drive gathered under a name; they stay where they are.
export const collectionSchema = z.object({
	id: collectionIdSchema,
	name: z.string(),
	description: z.string().nullable(),
	// The image at the top of its album, one of its items.
	coverId: nodeIdSchema.nullable(),
	// The items outside the trash.
	itemCount: z.number().int().nonnegative(),
	createdAt: z.iso.datetime(),
	updatedAt: z.iso.datetime(),
});

// By name.
export const collectionListSchema = z.object({ items: z.array(collectionSchema) });

export const collectionParamsSchema = z.object({ collectionId: collectionIdSchema });

export const collectionItemParamsSchema = z.object({ collectionId: collectionIdSchema, nodeId: nodeIdSchema });

export type CollectionMoveRequest = z.input<typeof collectionMoveRequestSchema>;

// Moving an item one place in the person's order: the keyboard's way, and the way on a phone.
const itemMoveSchema = z.enum(['up', 'down']);

export const ITEM_MOVE = literalsOf(itemMoveSchema.options);

export const collectionMoveRequestSchema = z.object({ direction: itemMoveSchema });

// An image of the collection as its cover, or null for none.
export const collectionCoverRequestSchema = z.object({ nodeId: nodeIdSchema.nullable() });
