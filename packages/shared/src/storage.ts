import { z } from 'zod';

import { locatedNodeSchema, nodeLocationSchema } from './views';

export type StorageInsights = z.infer<typeof storageInsightsSchema>;

export type FolderSpace = z.infer<typeof folderSpaceSchema>;

export type StorageTotals = z.infer<typeof storageTotalsSchema>;

// The space under one folder at the root, its subfolders included; the root's own files are the
// entry without a folder.
const folderSpaceSchema = z.object({ folder: nodeLocationSchema.nullable(), bytes: z.number().int().nonnegative() });

// Over the whole drive, where the lists stop at a few: what deleting the extra copies would free
// (every file of a group of copies but one), and what has not changed in STALE_FILE_DAYS.
const storageTotalsSchema = z.object({
	copiesBytes: z.number().int().nonnegative(),
	copiesFiles: z.number().int().nonnegative(),
	staleBytes: z.number().int().nonnegative(),
	staleFiles: z.number().int().nonnegative(),
});

// Short, bounded lists: no pagination.
export const storageInsightsSchema = z.object({
	largest: z.array(locatedNodeSchema),
	// Files not changed for a long while (STALE_FILE_DAYS), largest first.
	stale: z.array(locatedNodeSchema),
	// Files sharing a name and a size: likely the same file kept twice, largest first.
	duplicates: z.array(z.object({ items: z.array(locatedNodeSchema) })),
	// Files whose current content the indexer could not read (a scanned PDF, a damaged file): out
	// of the search by content and of what the assistant reads. Largest first.
	unreadable: z.array(locatedNodeSchema),
	byFolder: z.array(folderSpaceSchema),
	totals: storageTotalsSchema,
});

// After this long without a change, a file shows among the ones to look at again.
export const STALE_FILE_DAYS = 180;
