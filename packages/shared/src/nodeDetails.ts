import { z } from 'zod';

export type NodeDetails = z.infer<typeof nodeDetailsSchema>;

export type ContentSummary = z.infer<typeof contentSummarySchema>;

// `failed`: the bytes were out of reach, tried again later. As the database keeps it.
export const CONTENT_STATUSES = ['ready', 'unreadable', 'failed'] as const;

const contentSummarySchema = z.discriminatedUnion('status', [
	z.object({ status: z.literal('unread') }),
	z.object({ status: z.literal('unreadable') }),
	z.object({
		status: z.literal('ready'),
		// The first lines, page and slide markers left out; empty for a file with no text (a photo).
		excerpt: z.string(),
		wordCount: z.number().int().nonnegative(),
		// Null when the file has no pages or slides (plain text, a spreadsheet, a photo).
		pageCount: z.number().int().nonnegative().nullable(),
		slideCount: z.number().int().nonnegative().nullable(),
		// When a photo was taken, from its EXIF: the camera's clock written as UTC, read as such.
		takenAt: z.iso.datetime().nullable(),
	}),
]);

export const nodeDetailsSchema = z.discriminatedUnion('kind', [
	z.object({
		kind: z.literal('folder'),
		// Right inside it.
		childCount: z.number().int().nonnegative(),
		// Anywhere under it.
		folderCount: z.number().int().nonnegative(),
		fileCount: z.number().int().nonnegative(),
		totalBytes: z.number().int().nonnegative(),
	}),
	z.object({
		kind: z.literal('file'),
		contentType: z.string(),
		versionCount: z.number().int().nonnegative(),
		activeLinkCount: z.number().int().nonnegative(),
		content: contentSummarySchema,
	}),
]);
