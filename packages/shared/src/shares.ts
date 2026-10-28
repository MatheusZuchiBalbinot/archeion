import { z } from 'zod';

import { downloadLinkSchema } from './uploads';

export type ShareLinkId = z.infer<typeof shareLinkIdSchema>;

export type ShareLinkDto = z.infer<typeof shareLinkSchema>;

export type CreatedShareLink = z.infer<typeof createdShareLinkSchema>;

export type PublicShare = z.infer<typeof publicShareSchema>;

const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_DAY = 24 * SECONDS_PER_HOUR;

// PLAN.md, seção 2: every link expires, between an hour and thirty days after it is made.
export const MIN_SHARE_LINK_SECONDS = SECONDS_PER_HOUR;
export const MAX_SHARE_LINK_SECONDS = 30 * SECONDS_PER_DAY;

// Keeps the list of a file's links short enough to show whole, without pagination.
export const MAX_ACTIVE_SHARE_LINKS_PER_FILE = 20;

// 32 random bytes in base64url.
export const shareTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export const shareLinkIdSchema = z.uuid().brand<'ShareLinkId'>();

export const createShareLinkRequestSchema = z.object({ expiresInSeconds: z.number().int().min(MIN_SHARE_LINK_SECONDS).max(MAX_SHARE_LINK_SECONDS) });

export const shareLinkSchema = z.object({ id: shareLinkIdSchema, expiresAt: z.iso.datetime(), createdAt: z.iso.datetime() });

// The only response that carries the token: the API keeps only its hash.
export const createdShareLinkSchema = z.object({ link: shareLinkSchema, token: shareTokenSchema });

export const shareLinkListSchema = z.object({ items: z.array(shareLinkSchema) });

export const shareLinkParamsSchema = z.object({ linkId: shareLinkIdSchema });

export const shareTokenParamsSchema = z.object({ token: shareTokenSchema });

// What the public page shows: the file, and a download link good for a few minutes.
export const publicShareSchema = z.object({ name: z.string(), sizeBytes: z.number().int(), contentType: z.string(), download: downloadLinkSchema });
