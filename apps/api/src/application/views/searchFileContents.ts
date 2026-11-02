import type { ContentMatch, ContentSearchQuery, DriveViews } from './driveViews';

export type SearchFileContents = (query: ContentSearchQuery) => Promise<ReadonlyArray<ContentMatch>>;

// Inside the files of the owner only: a folder of someone else is simply an empty scope.
export function buildSearchFileContents(views: DriveViews): SearchFileContents {
	return function searchFileContents(query: ContentSearchQuery): Promise<ReadonlyArray<ContentMatch>> {
		return views.searchContent(query);
	};
}
