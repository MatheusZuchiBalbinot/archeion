import { MS_PER_DAY, STALE_FILE_DAYS, type StorageTotals, type UserId } from '@archeion/shared';

import type { Clock } from '../shared/clock';
import type { LocatedEntry } from '../shared/located';
import type { CopyKey, FolderSpace, StorageReads } from './storageReads';

export type StorageInsightsResult = {
	readonly largest: ReadonlyArray<LocatedEntry<null>>;
	readonly stale: ReadonlyArray<LocatedEntry<null>>;
	readonly duplicates: ReadonlyArray<ReadonlyArray<LocatedEntry<null>>>;
	readonly unreadable: ReadonlyArray<LocatedEntry<null>>;
	readonly byFolder: ReadonlyArray<FolderSpace>;
	readonly totals: StorageTotals;
};

export type GetStorageInsights = (ownerId: UserId) => Promise<StorageInsightsResult>;

const LARGEST_LIMIT = 10;
const STALE_LIMIT = 10;
const UNREADABLE_LIMIT = 10;
// Rows, not groups: a group of copies takes two or more.
const DUPLICATE_ROWS_LIMIT = 40;
const FOLDER_LIMIT = 8;

export type GetStorageInsightsDependencies = {
	readonly views: StorageReads;
	readonly clock: Clock;
};

export function buildGetStorageInsights({ views, clock }: GetStorageInsightsDependencies): GetStorageInsights {
	return async function getStorageInsights(ownerId: UserId): Promise<StorageInsightsResult> {
		const unchangedSince = new Date(clock().getTime() - STALE_FILE_DAYS * MS_PER_DAY);
		const [largest, stale, unreadable, duplicateRows, byFolder, totals] = await Promise.all([
			views.listLargestFiles(ownerId, LARGEST_LIMIT),
			views.listStaleFiles(ownerId, unchangedSince, STALE_LIMIT),
			views.listUnreadableFiles(ownerId, UNREADABLE_LIMIT),
			views.listPossibleDuplicates(ownerId, DUPLICATE_ROWS_LIMIT),
			views.spaceByTopFolder(ownerId, FOLDER_LIMIT),
			views.storageTotals(ownerId, unchangedSince),
		]);

		return { largest, stale, unreadable, duplicates: groupCopies(duplicateRows), byFolder, totals };
	};
}

/**
 * Groups the rows, which come sorted so the copies of a file sit together. A group the row limit
 * cut down to one file is dropped: alone, it is not a duplicate on the page.
 */
function groupCopies(rows: ReadonlyArray<LocatedEntry<CopyKey>>): ReadonlyArray<ReadonlyArray<LocatedEntry<null>>> {
	const groups = new Map<CopyKey, Array<LocatedEntry<null>>>();

	for (const { sortKey, ...entry } of rows) {
		const group = groups.get(sortKey) ?? [];

		groups.set(sortKey, [...group, { ...entry, sortKey: null }]);
	}

	return [...groups.values()].filter((group) => group.length > 1);
}
