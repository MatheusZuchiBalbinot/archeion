import type { ContentMatch, ContentSearchQuery, DriveViews } from '../views/driveViews';

export type SearchFileContents = (query: ContentSearchQuery) => Promise<ReadonlyArray<ContentMatch>>;

// A folder of someone else is simply an empty scope.
export function buildSearchFileContents(views: DriveViews): SearchFileContents {
	return function searchFileContents(query: ContentSearchQuery): Promise<ReadonlyArray<ContentMatch>> {
		return views.searchContent(query);
	};
}
