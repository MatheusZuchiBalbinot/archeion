import { z } from 'zod';

import { downloadLinkSchema } from './uploads';

export type ShareLinkId = z.infer<typeof shareLinkIdSchema>;

export type ShareLinkDto = z.infer<typeof shareLinkSchema>;

// What a client sends; the password and the limit may be left out.
export type CreateShareLinkRequest = z.input<typeof createShareLinkRequestSchema>;

export type CreatedShareLink = z.infer<typeof createdShareLinkSchema>;

export type PublicShare = z.infer<typeof publicShareSchema>;

export type ShareDetails = z.infer<typeof shareDetailsSchema>;

export type ShareAccess = z.infer<typeof shareAccessSchema>;

export type SharedSummary = z.infer<typeof sharedSummarySchema>;

export type ShareLinkList = z.infer<typeof shareLinkListSchema>;

const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_DAY = 24 * SECONDS_PER_HOUR;

// Every link expires, between an hour and thirty days after it is made.
export const MIN_SHARE_LINK_SECONDS = SECONDS_PER_HOUR;
export const MAX_SHARE_LINK_SECONDS = 30 * SECONDS_PER_DAY;

// Keeps the list of a file's links short enough to show whole, without pagination.
export const MAX_ACTIVE_SHARE_LINKS_PER_FILE = 20;

// A link's password: short ones are guessed, and the access route lets few tries through.
export const MIN_SHARE_PASSWORD_LENGTH = 8;
export const MAX_SHARE_PASSWORD_LENGTH = 128;

// How many times a link may hand out the file (opened or downloaded), when it is limited.
const MAX_SHARE_LINK_ACCESSES = 1000;

// 32 random bytes in base64url.
export const shareTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export const shareLinkIdSchema = z.uuid().brand<'ShareLinkId'>();

export const sharePasswordSchema = z.string().min(MIN_SHARE_PASSWORD_LENGTH).max(MAX_SHARE_PASSWORD_LENGTH);

// A password and a limit of accesses are each optional: null leaves the link open, or unlimited.
export const createShareLinkRequestSchema = z.object({
	expiresInSeconds: z.number().int().min(MIN_SHARE_LINK_SECONDS).max(MAX_SHARE_LINK_SECONDS),
	password: sharePasswordSchema.nullable().default(null),
	maxAccesses: z.number().int().min(1).max(MAX_SHARE_LINK_ACCESSES).nullable().default(null),
});

// The password itself never leaves the API, only whether there is one.
export const shareLinkSchema = z.object({
	id: shareLinkIdSchema,
	expiresAt: z.iso.datetime(),
	createdAt: z.iso.datetime(),
	hasPassword: z.boolean(),
	maxAccesses: z.number().int().nullable(),
	accessCount: z.number().int(),
	lastAccessedAt: z.iso.datetime().nullable(),
});

// The only response that carries the token: the API keeps only its hash.
export const createdShareLinkSchema = z.object({ link: shareLinkSchema, token: shareTokenSchema });

export const shareLinkListSchema = z.object({ items: z.array(shareLinkSchema) });

export const shareLinkParamsSchema = z.object({ linkId: shareLinkIdSchema });

export const shareTokenParamsSchema = z.object({ token: shareTokenSchema });

// What the public page shows before anyone opens the file: what it is, and whether it asks for a
// password. No link to the bytes: handing them out is an access, counted by POST, never by GET.
// What the shared file is. Behind a password, only the right password tells it: a name can be the
// secret itself ("resignation-letter.pdf").
export const shareDetailsSchema = z.object({ name: z.string(), sizeBytes: z.number().int(), contentType: z.string() });

export const publicShareSchema = z.discriminatedUnion('requiresPassword', [
	z.object({ requiresPassword: z.literal(true) }),
	shareDetailsSchema.extend({ requiresPassword: z.literal(false) }),
]);

// Opening or downloading a shared file, or unlocking what it is: the password when the link has one.
export const shareAccessRequestSchema = z.object({ password: z.string().max(MAX_SHARE_PASSWORD_LENGTH).nullable().default(null) });

// A download link good for a few minutes; the page previews and downloads from it.
export const shareAccessSchema = z.object({ download: downloadLinkSchema });

// From here on a link is about to stop working, and the shared page says so.
export const EXPIRING_SOON_DAYS = 7;

// Over every shared file, not only the page loaded: how many have a working link, and how many of
// those stop working within EXPIRING_SOON_DAYS.
export const sharedSummarySchema = z.object({ items: z.number().int().nonnegative(), expiringSoon: z.number().int().nonnegative() });

// More time for a link, counted from now: its address stays, so whoever has it keeps it.
export const extendShareLinkRequestSchema = z.object({ expiresInSeconds: z.number().int().min(MIN_SHARE_LINK_SECONDS).max(MAX_SHARE_LINK_SECONDS) });
