import { z } from 'zod';

import { nodeIdSchema } from './ids';
import { MAX_FILE_SIZE_BYTES } from './limits';
import { nodeNameSchema } from './nodeName';

export type StartUploadRequest = z.input<typeof startUploadRequestSchema>;

export type UploadTicket = z.infer<typeof uploadTicketSchema>;

export type DownloadLink = z.infer<typeof downloadLinkSchema>;

export const startUploadRequestSchema = z.object({
	parentId: nodeIdSchema,
	name: nodeNameSchema,
	// At least one byte: an empty file has no content to check, and some storages refuse it.
	sizeBytes: z.number().int().min(1).max(MAX_FILE_SIZE_BYTES),
});

// The browser sends the file straight to storage: a form POST to `url` with `fields` first and
// the file last. The storage refuses a file of any size other than the declared one.
export const uploadTicketSchema = z.object({
	uploadId: nodeIdSchema,
	url: z.url(),
	fields: z.record(z.string(), z.string()),
	expiresAt: z.iso.datetime(),
});

export const uploadParamsSchema = z.object({ uploadId: nodeIdSchema });

export const fileParamsSchema = z.object({ fileId: nodeIdSchema });

// A URL that downloads the file as an attachment, good for a few minutes only.
export const downloadLinkSchema = z.object({ url: z.url(), expiresAt: z.iso.datetime() });
