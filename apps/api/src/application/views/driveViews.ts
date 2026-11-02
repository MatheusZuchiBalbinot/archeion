import type { NodeId, SearchType, SharedSummary, SizeRange, UserId } from '@archeion/shared';

import type { HighlightPart } from '../../domain/search/highlight';
import type { NodeSortKey } from '../nodes/nodeRepository';
import type { LocatedEntry, TimeSortKey, ViewQuery } from '../shared/located';

// Where to look inside files: the whole drive, one folder with everything under it, the files
// shared by link, or the favorites.
export type ContentScope =
	| { readonly kind: 'everywhere' }
	| { readonly kind: 'folder'; readonly folderId: NodeId }
	| { readonly kind: 'shared' }
	| { readonly kind: 'starred' };

export type ContentSearchQuery = {
	readonly ownerId: UserId;
	// Words as a person types them: quotes for a phrase, "or", a minus to leave a word out.
	readonly text: string;
	readonly scope: ContentScope;
	readonly limit: number;
};

// A file whose text matches, with a few words around where it does.
export type ContentMatch = LocatedEntry<null> & {
	readonly snippet: ReadonlyArray<HighlightPart>;
};

// An image with the date it was taken (null when its EXIF has none); sorted by that date, or the
// upload's when there is none.
export type PhotoEntry = LocatedEntry<TimeSortKey> & {
	readonly takenAt: Date | null;
};

export type SearchViewQuery = ViewQuery<NodeSortKey> & {
	readonly text: string;
	readonly type: SearchType | null;
	readonly modifiedSince: Date | null;
	readonly size: SizeRange | null;
};

/**
 * The views of the drive that cut across folders, as the sidebar lists them, and its searches.
 * Each is scoped to the owner and leaves out the root, the trash and pending uploads.
 */
export interface DriveViews {
	listStarred(query: ViewQuery<TimeSortKey>): Promise<ReadonlyArray<LocatedEntry<TimeSortKey>>>;
	// Files only: a folder changes whenever it is renamed or moved, which is not "worked on".
	listRecentFiles(query: ViewQuery<TimeSortKey>): Promise<ReadonlyArray<LocatedEntry<TimeSortKey>>>;
	// Files with at least one active share link, by name.
	listShared(query: ViewQuery<NodeSortKey>): Promise<ReadonlyArray<LocatedEntry<NodeSortKey>>>;
	// How many files have a working link, and how many of those stop working before `soon`.
	summarizeShared(ownerId: UserId, soon: Date): Promise<SharedSummary>;
	// The owner's images, newest first by the date taken or uploaded.
	listPhotos(query: ViewQuery<TimeSortKey>): Promise<ReadonlyArray<PhotoEntry>>;
	// Folders and files whose name contains the text, ignoring case, folders first and by name.
	search(query: SearchViewQuery): Promise<ReadonlyArray<LocatedEntry<NodeSortKey>>>;
	// Names close to the text without containing it, closest first.
	searchSimilarNames(ownerId: UserId, text: string, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>>;
	// Files whose read text matches, best match first; only text read from their current content.
	searchContent(query: ContentSearchQuery): Promise<ReadonlyArray<ContentMatch>>;
}
