import { z } from 'zod';

import { nodeIdSchema } from './ids';
import { MAX_FILE_SIZE_BYTES } from './limits';
import { nodeNameSchema } from './nodeName';
import { MAX_SHARE_LINK_SECONDS, MAX_SHARE_PASSWORD_LENGTH, MIN_SHARE_LINK_SECONDS, sharePasswordSchema, shareTokenSchema } from './shares';

export type CreateUploadLinkRequest = z.input<typeof createUploadLinkRequestSchema>;

export type UploadLinkDto = z.infer<typeof uploadLinkSchema>;

export type CreatedUploadLink = z.infer<typeof createdUploadLinkSchema>;

export type PublicUploadLink = z.infer<typeof publicUploadLinkSchema>;

export type UploadLinkDetails = z.infer<typeof uploadLinkDetailsSchema>;

export type PublicUploadStartRequest = z.input<typeof publicUploadStartRequestSchema>;

export type UploadLinkList = z.infer<typeof uploadLinkListSchema>;

export type PublicUploadCompleted = z.infer<typeof publicUploadCompletedSchema>;

// Enough for a semester of receipts or the photos of a party; a link is not a mailbox.
export const MAX_UPLOAD_LINK_FILES = 500;
export const MAX_ACTIVE_UPLOAD_LINKS_PER_FOLDER = 10;

export const uploadLinkIdSchema = z.uuid().brand<'UploadLinkId'>();

export type UploadLinkId = z.infer<typeof uploadLinkIdSchema>;

// A link anyone can use to send files into one folder, without an account and without seeing it.
export const createUploadLinkRequestSchema = z.object({
	expiresInSeconds: z.number().int().min(MIN_SHARE_LINK_SECONDS).max(MAX_SHARE_LINK_SECONDS),
	password: sharePasswordSchema.nullable().default(null),
	// How many files the link takes in all; null for up to MAX_UPLOAD_LINK_FILES.
	maxFiles: z.number().int().min(1).max(MAX_UPLOAD_LINK_FILES).nullable().default(null),
});

const uploadLinkSchema = z.object({
	id: uploadLinkIdSchema,
	folderId: nodeIdSchema,
	createdAt: z.iso.datetime(),
	expiresAt: z.iso.datetime(),
	hasPassword: z.boolean(),
	maxFiles: z.number().int().positive(),
	filesReceived: z.number().int().nonnegative(),
});

export const uploadLinkListSchema = z.object({ items: z.array(uploadLinkSchema) });

// The token is in the answer this once: only its hash is stored.
export const createdUploadLinkSchema = z.object({ link: uploadLinkSchema, token: shareTokenSchema });

export const uploadLinkParamsSchema = z.object({ linkId: uploadLinkIdSchema });

// The same kind of token as a share link's.
export const uploadLinkTokenParamsSchema = z.object({ token: shareTokenSchema });

export const uploadLinkUploadParamsSchema = uploadLinkTokenParamsSchema.extend({ uploadId: nodeIdSchema });

// What the sender sees: where the files go, and nothing else of the owner's drive.
// Where the files go and how many more the link takes. Behind a password, only the right password
// tells it: the folder's name says whose it is and what for.
export const uploadLinkDetailsSchema = z.object({
	folderName: z.string(),
	// Files the link still takes.
	filesLeft: z.number().int().nonnegative(),
	expiresAt: z.iso.datetime(),
});

export const publicUploadLinkSchema = z.discriminatedUnion('requiresPassword', [
	z.object({ requiresPassword: z.literal(true) }),
	uploadLinkDetailsSchema.extend({ requiresPassword: z.literal(false) }),
]);

export const uploadLinkUnlockRequestSchema = z.object({ password: z.string().max(MAX_SHARE_PASSWORD_LENGTH).nullable().default(null) });

export const publicUploadStartRequestSchema = z.object({
	name: nodeNameSchema,
	sizeBytes: z.number().int().min(1).max(MAX_FILE_SIZE_BYTES),
	// Asked again with every file: the page keeps no session.
	password: z.string().max(MAX_SHARE_PASSWORD_LENGTH).nullable().default(null),
});

// What the sender learns once a file is in: the name it got (another, when the folder had one).
export const publicUploadCompletedSchema = z.object({ name: z.string() });
