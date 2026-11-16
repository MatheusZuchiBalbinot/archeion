import { z } from 'zod';

import { nodeIdSchema, userIdSchema } from './ids';

export type MeResponse = z.infer<typeof meResponseSchema>;
export type UsageResponse = z.infer<typeof usageResponseSchema>;

export type SignOutResponse = z.infer<typeof signOutResponseSchema>;

export type DeleteAccountRequest = z.infer<typeof deleteAccountRequestSchema>;

// The longest an email address can be.
const MAX_EMAIL_LENGTH = 320;

// Without a model set up, the web leaves out what would ask it, instead of failing after the click.
// Where download-only files are accepted, the web lets a file of any other name go to the API.
export const meResponseSchema = z.object({
	id: userIdSchema,
	email: z.string(),
	rootFolderId: nodeIdSchema,
	isAssistantAvailable: z.boolean(),
	acceptsDownloadOnlyFiles: z.boolean(),
	// The shared demonstration account: anyone may be in it, and it starts over now and then.
	isDemo: z.boolean(),
});

export type DemoAvailability = z.infer<typeof demoAvailabilitySchema>;

// Asked before any session, by the sign-in page: whether to offer "Try it".
export const demoAvailabilitySchema = z.object({ isAvailable: z.boolean() });

// How much of the account is taken: the bytes count uploads still on their way, as the quota does.
export const usageResponseSchema = z.object({
	usedBytes: z.number().int().nonnegative(),
	quotaBytes: z.number().int().positive(),
	itemCount: z.number().int().nonnegative(),
	itemLimit: z.number().int().positive(),
	// The bytes of the files in the drive by type, largest first: the trash and the earlier versions
	// are counted apart, below, as what can be freed.
	byContentType: z.array(z.object({ contentType: z.string(), bytes: z.number().int().nonnegative(), files: z.number().int().nonnegative() })),
	// What the trash holds until it is emptied (or its 30 days pass), and what the earlier versions of
	// the files take: both count in the quota.
	trashBytes: z.number().int().nonnegative(),
	trashFiles: z.number().int().nonnegative(),
	versionBytes: z.number().int().nonnegative(),
	// Requests to the model today, failed ones included, against the daily allowance.
	aiRequestsToday: z.number().int().nonnegative(),
	aiRequestsPerDay: z.number().int().positive(),
});

// Where to send the browser to end the identity provider's own session, when it has one.
export const signOutResponseSchema = z.object({ logoutUrl: z.url().nullable() });

// The account's email typed again: deleting it cannot be undone.
export const deleteAccountRequestSchema = z.object({ confirmation: z.string().max(MAX_EMAIL_LENGTH) });

// How many sessions ending the others closed.
export const endedSessionsSchema = z.object({ ended: z.number().int().nonnegative() });

export type EndedSessions = z.infer<typeof endedSessionsSchema>;
