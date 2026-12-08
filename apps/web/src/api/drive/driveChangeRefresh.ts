import type { QueryClient, QueryKey } from '@tanstack/react-query';

import type { DriveChange, DriveEventType } from '@archeion/shared';

import { whenNoPendingChanges } from '../pendingChanges';
import { QUERY_KEYS } from '../queryKeys';

export type DriveRefresher = {
	readonly refresh: (queryKeys: ReadonlyArray<QueryKey>) => void;
	readonly stop: () => void;
};

const DRIVE: ReadonlyArray<QueryKey> = [QUERY_KEYS.folders];
const DRIVE_AND_COUNTS: ReadonlyArray<QueryKey> = [QUERY_KEYS.folders, QUERY_KEYS.driveWide];
const EVERYTHING: ReadonlyArray<QueryKey> = [QUERY_KEYS.folders, QUERY_KEYS.driveWide, QUERY_KEYS.trash];

// What each change leaves stale, as the page's own change of the same kind refreshes it: the reads of
// the whole drive only for what moves their counts.
const REFRESHED_BY: Readonly<Record<DriveEventType, ReadonlyArray<QueryKey>>> = {
	folder_created: DRIVE,
	item_renamed: DRIVE,
	items_moved: EVERYTHING,
	items_trashed: EVERYTHING,
	items_restored: EVERYTHING,
	items_deleted: EVERYTHING,
	file_uploaded: DRIVE,
	item_copied: DRIVE,
	copy_progressed: DRIVE,
	copy_finished: DRIVE_AND_COUNTS,
	file_version_restored: DRIVE,
	folder_rewound: EVERYTHING,
	rewind_failed: EVERYTHING,
	share_link_created: DRIVE,
	share_link_revoked: DRIVE,
};

// The changes that come this close together (a folder's copy, a batch of uploads) refresh once.
const FLUSH_DELAY_MS = 1000;

// Everything shown, for when changes may have gone unheard.
export const RESYNC_KEYS = EVERYTHING;

export function refreshKeysOf(change: DriveChange): ReadonlyArray<QueryKey> {
	return REFRESHED_BY[change.type];
}

/**
 * Refreshes what the drive's changes leave stale, a batch at a time, once the page's own changes on
 * their way have their answer. A fetch already under way is left to finish instead of starting over.
 */
export function createDriveRefresher(queryClient: QueryClient): DriveRefresher {
	const waiting = new Map<string, QueryKey>();
	let timer: ReturnType<typeof setTimeout> | null = null;
	let isStopped = false;

	function refresh(queryKeys: ReadonlyArray<QueryKey>): void {
		for (const queryKey of queryKeys) {
			waiting.set(JSON.stringify(queryKey), queryKey);
		}

		timer ??= setTimeout(() => void flush(), FLUSH_DELAY_MS);
	}

	// The keys are read after the wait: those that came meanwhile go in this batch.
	async function flush(): Promise<void> {
		await whenNoPendingChanges();

		const queryKeys = [...waiting.values()];

		waiting.clear();
		timer = null;

		if (isStopped) {
			return;
		}

		await Promise.all(queryKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey }, { cancelRefetch: false })));
	}

	function stop(): void {
		isStopped = true;
		waiting.clear();

		if (timer !== null) {
			clearTimeout(timer);
		}
	}

	return { refresh, stop };
}
