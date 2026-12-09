import type { UserId } from '@archeion/shared';

import type { LocatedEntry } from '../shared/located';
import type { DriveViews } from '../views/driveViews';

export type SearchSimilarNamesInput = {
	readonly ownerId: UserId;
	readonly text: string;
};

export type SearchSimilarNames = (input: SearchSimilarNamesInput) => Promise<ReadonlyArray<LocatedEntry<null>>>;

// A few: they are a hint beside the results, not a second list to page through.
const SIMILAR_NAMES_LIMIT = 5;

export function buildSearchSimilarNames(views: DriveViews): SearchSimilarNames {
	return function searchSimilarNames({
		ownerId,
		text,
	}: SearchSimilarNamesInput): Promise<ReadonlyArray<LocatedEntry<null>>> {
		return views.searchSimilarNames(ownerId, text, SIMILAR_NAMES_LIMIT);
	};
}
