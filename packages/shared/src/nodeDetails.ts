import { z } from 'zod';

export type NodeDetails = z.infer<typeof nodeDetailsSchema>;

export type ContentSummary = z.infer<typeof contentSummarySchema>;

// What reading a file's content gave, as the database keeps it: its text, nothing usable in it, or a
// failure to reach the bytes, tried again later.
export const CONTENT_STATUSES = ['ready', 'unreadable', 'failed'] as const;

// What the indexer made of a file's current content: not read yet, not readable, or read.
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

// What the details panel adds to an item beyond its row: what a folder holds, and for a file its
// type, versions, links and what was read from it.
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
