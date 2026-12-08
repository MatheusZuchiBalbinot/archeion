import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

import { nodeIdSchema, type DriveChange } from '@archeion/shared';

import { trackPendingChange } from '../pendingChanges';
import { QUERY_KEYS } from '../queryKeys';
import { createDriveRefresher, refreshKeysOf, type DriveRefresher } from './driveChangeRefresh';

const FOLDER_ID = nodeIdSchema.parse('01900000-0000-7000-8000-000000000001');
const RENAMED: DriveChange = { type: 'item_renamed', folderIds: [FOLDER_ID], jobId: null };
const TRASHED: DriveChange = { type: 'items_trashed', folderIds: [FOLDER_ID], jobId: null };
const FLUSH_MS = 1000;

describe('the refresh of the drive on its changes', () => {
	let queryClient: QueryClient;
	let refresher: DriveRefresher;
	let invalidate: MockInstance<QueryClient['invalidateQueries']>;

	beforeEach(() => {
		vi.useFakeTimers();
		queryClient = new QueryClient();
		refresher = createDriveRefresher(queryClient);
		invalidate = vi.spyOn(queryClient, 'invalidateQueries');
	});

	afterEach(() => {
		refresher.stop();
		vi.useRealTimers();
	});

	function refreshedKeys(): ReadonlyArray<unknown> {
		return invalidate.mock.calls.map(([filters]) => filters?.queryKey);
	}

	it('fetches the trash and the counts again only for what changes them', () => {
		expect(refreshKeysOf(RENAMED)).toEqual([QUERY_KEYS.folders]);
		expect(refreshKeysOf(TRASHED)).toEqual([QUERY_KEYS.folders, QUERY_KEYS.driveWide, QUERY_KEYS.trash]);
	});

	it('refreshes once for a burst of changes, each key once, without cutting short a fetch under way', async () => {
		refresher.refresh(refreshKeysOf(RENAMED));
		refresher.refresh(refreshKeysOf(TRASHED));
		await vi.advanceTimersByTimeAsync(FLUSH_MS);

		expect(refreshedKeys()).toEqual([QUERY_KEYS.folders, QUERY_KEYS.driveWide, QUERY_KEYS.trash]);
		expect(invalidate).toHaveBeenCalledWith({ queryKey: QUERY_KEYS.folders }, { cancelRefetch: false });
	});

	it("waits for the page's own change on its way before refreshing", async () => {
		const { promise, resolve } = Promise.withResolvers<void>();

		void trackPendingChange(promise);
		refresher.refresh(refreshKeysOf(RENAMED));
		await vi.advanceTimersByTimeAsync(FLUSH_MS);

		expect(refreshedKeys()).toEqual([]);

		resolve();
		await vi.advanceTimersByTimeAsync(0);

		expect(refreshedKeys()).toEqual([QUERY_KEYS.folders]);
	});

	it('refreshes nothing once stopped', async () => {
		refresher.refresh(refreshKeysOf(RENAMED));
		refresher.stop();
		await vi.advanceTimersByTimeAsync(FLUSH_MS);

		expect(refreshedKeys()).toEqual([]);
	});
});
