import type { UserId } from '@archeion/shared';

import type { LocatedEntry, NodeViews } from './nodeViews';

export type SearchSimilarNames = (input: { readonly ownerId: UserId; readonly text: string }) => Promise<ReadonlyArray<LocatedEntry<null>>>;

// A few: they are a hint beside the results, not a second list to page through.
const SIMILAR_NAMES_LIMIT = 5;

export function buildSearchSimilarNames(views: NodeViews): SearchSimilarNames {
	return function searchSimilarNames({ ownerId, text }): Promise<ReadonlyArray<LocatedEntry<null>>> {
		return views.searchSimilarNames(ownerId, text, SIMILAR_NAMES_LIMIT);
	};
}
