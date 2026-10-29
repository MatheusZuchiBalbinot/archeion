import { z } from 'zod';

import { nodeIdSchema, userIdSchema } from './ids';

export type MeResponse = z.infer<typeof meResponseSchema>;
export type UsageResponse = z.infer<typeof usageResponseSchema>;

export type SignOutResponse = z.infer<typeof signOutResponseSchema>;

export const meResponseSchema = z.object({ id: userIdSchema, email: z.string(), rootFolderId: nodeIdSchema });

// Where to send the browser to end the identity provider's own session, when it has one.
// How much of the account is taken: the bytes count uploads still on their way, as the quota does.
export const usageResponseSchema = z.object({
	usedBytes: z.number().int().nonnegative(),
	quotaBytes: z.number().int().positive(),
	itemCount: z.number().int().nonnegative(),
	itemLimit: z.number().int().positive(),
	// The bytes of the files by type, the trash included, largest first.
	byContentType: z.array(z.object({ contentType: z.string(), bytes: z.number().int().nonnegative(), files: z.number().int().positive() })),
});

export const signOutResponseSchema = z.object({ logoutUrl: z.url().nullable() });
