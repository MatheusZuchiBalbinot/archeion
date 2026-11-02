import type { LocatedNode, StorageInsights } from '@archeion/shared';

import type { DriveItemsListing } from '@/components/drive/DriveItems/DriveItems';
import { fromLocatedNode, type DriveItem } from '@/components/nodes/driveItem/driveItem';

import type { StorageInsightsState } from '../useStorageInsights/useStorageInsights';

// The page's lists are short and whole: there is never a next page to load.
export function readyListing(items: ReadonlyArray<DriveItem>): DriveItemsListing {
	return { status: 'ready', items, hasMore: false, isLoadingMore: false, loadMore: () => undefined };
}

// One list of the page, loading and failing with the whole page.
export function listingOf(state: StorageInsightsState, pick: (insights: StorageInsights) => ReadonlyArray<LocatedNode>): DriveItemsListing {
	if (state.status !== 'ready') {
		return state;
	}

	return readyListing(pick(state.insights).map(fromLocatedNode));
}
