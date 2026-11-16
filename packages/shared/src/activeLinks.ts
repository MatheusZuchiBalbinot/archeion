import { z } from 'zod';

import { albumLinkIdSchema } from './albums';
import { collectionIdSchema } from './collections';
import { folderLinkIdSchema } from './folderLinks';
import { nodeIdSchema } from './ids';
import { shareLinkIdSchema } from './shares';
import { uploadLinkIdSchema } from './uploadLinks';
import { nodeLocationSchema } from './views';

export type ActiveLinks = z.infer<typeof activeLinksSchema>;

const linkLifeSchema = { expiresAt: z.iso.datetime(), hasPassword: z.boolean() };

/**
 * Everything the person has made public that still works, in one place: the share links of files,
 * the requests for files into folders, the albums and the folders shared to look through. What each has done so far, to judge whether
 * to give it more time or end it.
 */
export const activeLinksSchema = z.object({
	shares: z.array(
		z.object({
			id: shareLinkIdSchema,
			file: z.object({ id: nodeIdSchema, name: z.string() }),
			accessCount: z.number().int().nonnegative(),
			maxAccesses: z.number().int().nullable(),
			...linkLifeSchema,
		}),
	),
	uploadLinks: z.array(
		z.object({
			id: uploadLinkIdSchema,
			folder: nodeLocationSchema,
			filesReceived: z.number().int().nonnegative(),
			maxFiles: z.number().int(),
			...linkLifeSchema,
		}),
	),
	albums: z.array(
		z.object({
			id: albumLinkIdSchema,
			collection: z.object({ id: collectionIdSchema, name: z.string() }),
			accessCount: z.number().int().nonnegative(),
			...linkLifeSchema,
		}),
	),
	folderLinks: z.array(
		z.object({
			id: folderLinkIdSchema,
			folder: nodeLocationSchema,
			accessCount: z.number().int().nonnegative(),
			...linkLifeSchema,
		}),
	),
});
