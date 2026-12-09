import { z } from 'zod';

import { fileVersionIdSchema, nodeIdSchema } from './ids';
import { MAX_FILE_SIZE_BYTES } from './limits';
import { literalsOf } from './literals';
import { nodeNameSchema } from './nodeName';

export type StartUploadRequest = z.input<typeof startUploadRequestSchema>;

export type StartFileUploadRequest = z.input<typeof startFileUploadRequestSchema>;

export type UploadTicket = z.infer<typeof uploadTicketSchema>;

export type NameConflictChoice = z.infer<typeof nameConflictChoiceSchema>;

export type DownloadLink = z.infer<typeof downloadLinkSchema>;

export type FileVersionDto = z.infer<typeof fileVersionSchema>;

export type FileVersionList = z.infer<typeof fileVersionListSchema>;

export type VersionTexts = z.infer<typeof versionTextsSchema>;

const nameConflictChoiceSchema = z.enum(['fail', 'keepBoth', 'replace']);

export const NAME_CONFLICT_CHOICE = literalsOf(nameConflictChoiceSchema.options);

export const startUploadRequestSchema = z.object({
	parentId: nodeIdSchema,
	name: nodeNameSchema,
	// At least one byte: an empty file has no content to check, and some storages refuse it.
	sizeBytes: z.number().int().min(1).max(MAX_FILE_SIZE_BYTES),
	// `replace` makes it the new content of the file that is there, which keeps the old one among its versions; keeping
	// both names the new one "name (2)".
	onConflict: nameConflictChoiceSchema.default('fail'),
});

// The upload replaces that file wherever it is now and whatever it is called, never another one.
export const startFileUploadRequestSchema = z.object({
	sizeBytes: z.number().int().min(1).max(MAX_FILE_SIZE_BYTES),
	// The file's `updatedAt` when its content was read: a file changed since then (a new version, a
	// rename, a move) answers version_conflict instead of losing that change unseen.
	baseUpdatedAt: z.iso.datetime(),
});

// A form POST to `url` with `fields` first and the file last. The storage refuses a file of any size other than the
// declared one.
export const uploadTicketSchema = z.object({
	uploadId: nodeIdSchema,
	// The name the file gets, which differs from the one sent when both are kept.
	name: z.string(),
	url: z.url(),
	fields: z.record(z.string(), z.string()),
	expiresAt: z.iso.datetime(),
});

export const uploadParamsSchema = z.object({ uploadId: nodeIdSchema });

export const fileParamsSchema = z.object({ fileId: nodeIdSchema });

// As an attachment, good for a few minutes.
export const downloadLinkSchema = z.object({ url: z.url(), expiresAt: z.iso.datetime() });

export const fileVersionParamsSchema = z.object({ fileId: nodeIdSchema, versionId: fileVersionIdSchema });

// `createdAt` is when it became the file's content.
const fileVersionSchema = z.object({
	id: fileVersionIdSchema,
	sizeBytes: z.number().int().nonnegative(),
	contentType: z.string(),
	createdAt: z.iso.datetime(),
});

// Newest first, at most MAX_FILE_VERSIONS: no pagination.
export const fileVersionListSchema = z.object({ items: z.array(fileVersionSchema) });

// Null when the indexer never read that content, or could not: a version replaced before its turn came keeps no text.
export const versionTextsSchema = z.object({ earlier: z.string().nullable(), current: z.string().nullable() });
