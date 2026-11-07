import { z } from 'zod';

import { nodeIdSchema } from './ids';
import { MAX_SHARE_LINK_SECONDS, MAX_SHARE_PASSWORD_LENGTH, MIN_SHARE_LINK_SECONDS, sharePasswordSchema, shareTokenSchema } from './shares';

export type AlbumLinkId = z.infer<typeof albumLinkIdSchema>;

export type AlbumLinkDto = z.infer<typeof albumLinkSchema>;

export type CreateAlbumLinkRequest = z.input<typeof createAlbumLinkRequestSchema>;

export type CreatedAlbumLink = z.infer<typeof createdAlbumLinkSchema>;

export type PublicAlbum = z.infer<typeof publicAlbumSchema>;

export type AlbumAccess = z.infer<typeof albumAccessSchema>;

export type AlbumFile = z.infer<typeof albumFileSchema>;

export type AlbumLinkList = z.infer<typeof albumLinkListSchema>;

// Keeps a collection's list of links short enough to show whole.
export const MAX_ACTIVE_ALBUM_LINKS = 10;
// The files an album page hands out at once, each with its own signed link: a gallery, not a copy
// of the drive.
export const MAX_ALBUM_FILES = 200;

export const albumLinkIdSchema = z.uuid().brand<'AlbumLinkId'>();

// An album is a collection shared by link: it expires like any link, and a password is optional.
export const createAlbumLinkRequestSchema = z.object({
	expiresInSeconds: z.number().int().min(MIN_SHARE_LINK_SECONDS).max(MAX_SHARE_LINK_SECONDS),
	password: sharePasswordSchema.nullable().default(null),
});

const albumLinkSchema = z.object({
	id: albumLinkIdSchema,
	expiresAt: z.iso.datetime(),
	createdAt: z.iso.datetime(),
	hasPassword: z.boolean(),
	accessCount: z.number().int(),
	lastAccessedAt: z.iso.datetime().nullable(),
});

// The only response that carries the token: the API keeps only its hash.
export const createdAlbumLinkSchema = z.object({ link: albumLinkSchema, token: shareTokenSchema });

export const albumLinkListSchema = z.object({ items: z.array(albumLinkSchema) });

export const albumLinkParamsSchema = z.object({ linkId: albumLinkIdSchema });

// What the public page shows before the album opens: its name, and whether it asks for a password.
// Behind a password the album's name stays unsaid too; opening it with the password tells it.
export const publicAlbumSchema = z.discriminatedUnion('requiresPassword', [
	z.object({ requiresPassword: z.literal(true) }),
	z.object({ requiresPassword: z.literal(false), name: z.string() }),
]);

export const albumAccessRequestSchema = z.object({ password: z.string().max(MAX_SHARE_PASSWORD_LENGTH).nullable().default(null) });

// One file of the album, with a link to its bytes good for a few minutes. The folders of the
// collection are not part of the album.
const albumFileSchema = z.object({
	id: nodeIdSchema,
	name: z.string(),
	sizeBytes: z.number().int().nonnegative(),
	contentType: z.string(),
	url: z.url(),
});

export const albumAccessSchema = z.object({
	name: z.string(),
	description: z.string().nullable(),
	// One of the files, the image the album opens with; null when it has none.
	coverId: nodeIdSchema.nullable(),
	files: z.array(albumFileSchema),
	expiresAt: z.iso.datetime(),
});
