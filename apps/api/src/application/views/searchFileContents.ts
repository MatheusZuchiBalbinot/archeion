import type { ContentMatch, ContentSearchQuery, NodeViews } from './nodeViews';

export type SearchFileContents = (query: ContentSearchQuery) => Promise<ReadonlyArray<ContentMatch>>;

// Inside the files of the owner only: a folder of someone else is simply an empty scope.
export function buildSearchFileContents(views: NodeViews): SearchFileContents {
	return function searchFileContents(query: ContentSearchQuery): Promise<ReadonlyArray<ContentMatch>> {
		return views.searchContent(query);
	};
}
