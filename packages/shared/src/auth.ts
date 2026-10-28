import { z } from 'zod';

import { nodeIdSchema, userIdSchema } from './ids';

export type MeResponse = z.infer<typeof meResponseSchema>;

export type SignOutResponse = z.infer<typeof signOutResponseSchema>;

export const meResponseSchema = z.object({ id: userIdSchema, email: z.string(), rootFolderId: nodeIdSchema });

// Where to send the browser to end the identity provider's own session, when it has one.
export const signOutResponseSchema = z.object({ logoutUrl: z.url().nullable() });
