import type { ProductEvents } from '../shared/productEvents';
import type { ContentMatch, ContentSearchQuery } from './driveViews';
import type { SearchFileContents } from './searchFileContents';

export type SearchDriveContentsDependencies = {
	readonly searchFileContents: SearchFileContents;
	readonly productEvents: ProductEvents;
};

export type SearchDriveContents = SearchFileContents;

/**
 * A person's search inside the files from the search page, counted as such; the assistant searches
 * through `searchFileContents` itself and is not counted.
 */
export function buildSearchDriveContents({ searchFileContents, productEvents }: SearchDriveContentsDependencies): SearchDriveContents {
	return async function searchDriveContents(query: ContentSearchQuery): Promise<ReadonlyArray<ContentMatch>> {
		const matches = await searchFileContents(query);

		productEvents.record({ name: 'search_performed', ownerId: query.ownerId, scope: 'content', hasResults: matches.length > 0 });

		return matches;
	};
}
