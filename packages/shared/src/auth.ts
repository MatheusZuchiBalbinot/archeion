import { z } from 'zod';

import { nodeIdSchema, userIdSchema } from './ids';

export type MeResponse = z.infer<typeof meResponseSchema>;
export type UsageResponse = z.infer<typeof usageResponseSchema>;

export type SignOutResponse = z.infer<typeof signOutResponseSchema>;

export type DeleteAccountRequest = z.infer<typeof deleteAccountRequestSchema>;

// The longest an email address can be.
const MAX_EMAIL_LENGTH = 320;

// Without a model set up, the web leaves out what would ask it, instead of failing after the click.
export const meResponseSchema = z.object({ id: userIdSchema, email: z.string(), rootFolderId: nodeIdSchema, isAssistantAvailable: z.boolean() });

// How much of the account is taken: the bytes count uploads still on their way, as the quota does.
export const usageResponseSchema = z.object({
	usedBytes: z.number().int().nonnegative(),
	quotaBytes: z.number().int().positive(),
	itemCount: z.number().int().nonnegative(),
	itemLimit: z.number().int().positive(),
	// The bytes by type, the trash and earlier versions included, largest first; a type only versions
	// still have counts no files.
	byContentType: z.array(z.object({ contentType: z.string(), bytes: z.number().int().nonnegative(), files: z.number().int().nonnegative() })),
	// Requests to the model today, failed ones included, against the daily allowance.
	aiRequestsToday: z.number().int().nonnegative(),
	aiRequestsPerDay: z.number().int().positive(),
});

// Where to send the browser to end the identity provider's own session, when it has one.
export const signOutResponseSchema = z.object({ logoutUrl: z.url().nullable() });

// The account's email typed again: deleting it cannot be undone.
export const deleteAccountRequestSchema = z.object({ confirmation: z.string().max(MAX_EMAIL_LENGTH) });
