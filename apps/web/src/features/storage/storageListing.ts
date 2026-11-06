import type { LocatedNode, StorageInsights } from '@archeion/shared';

import { STATUS } from '@/constants/archeion';
import type { DriveItemsListing } from '@/features/drive/driveItems/DriveItems';
import { fromLocatedNode, type DriveItem } from '@/features/items/driveItem';

import type { StorageInsightsState } from './useStorageInsights';

// The page's lists are short and whole: there is never a next page to load.
export function readyListing(items: ReadonlyArray<DriveItem>): DriveItemsListing {
	return { status: 'ready', items, hasMore: false, isLoadingMore: false, loadMore: () => undefined };
}

// One list of the page, loading and failing with the whole page.
export function listingOf(state: StorageInsightsState, pick: (insights: StorageInsights) => ReadonlyArray<LocatedNode>): DriveItemsListing {
	if (state.status !== STATUS.ready) {
		return state;
	}

	return readyListing(pick(state.insights).map(fromLocatedNode));
}
