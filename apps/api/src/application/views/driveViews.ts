import type { HighlightPart, ItemType, NodeId, SearchType, SharedSummary, SizeRange, UserId } from '@archeion/shared';

import type { NodeSortKey } from '../nodes/nodeRepository';
import type { ItemTypeCounts } from '../shared/itemTypeCounts';
import type { LocatedEntry, TimeSortKey, ViewQuery } from '../shared/located';

// Where to look inside files: the whole drive, one folder with everything under it, the files
// shared by link, or the favorites.
export type SearchArea =
	| { readonly kind: 'everywhere' }
	| { readonly kind: 'folder'; readonly folderId: NodeId }
	| { readonly kind: 'shared' }
	| { readonly kind: 'starred' };

// What a search is narrowed to, by name or inside files alike; null for no narrowing.
export type SearchNarrowing = {
	readonly type: SearchType | null;
	readonly modifiedSince: Date | null;
	readonly size: SizeRange | null;
};

export type ContentSearchQuery = SearchNarrowing & {
	readonly ownerId: UserId;
	// Words as a person types them: quotes for a phrase, "or", a minus to leave a word out.
	readonly text: string;
	readonly scope: SearchArea;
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

// The views whose list a kind of item narrows, and whose kinds are counted.
export type TypedView = 'starred' | 'recent' | 'shared';

export type TypedViewQuery<TSortKey> = ViewQuery<TSortKey> & {
	// Folders or files of one kind only; null for every item.
	readonly type: ItemType | null;
};

export type SearchViewQuery = ViewQuery<NodeSortKey> & {
	readonly text: string;
	readonly scope: SearchArea;
	readonly type: SearchType | null;
	readonly modifiedSince: Date | null;
	readonly size: SizeRange | null;
};

/**
 * The views of the drive that cut across folders, as the sidebar lists them, and its searches.
 * Each is scoped to the owner and leaves out the root, the trash and pending uploads.
 */
export interface DriveViews {
	listStarred(query: TypedViewQuery<TimeSortKey>): Promise<ReadonlyArray<LocatedEntry<TimeSortKey>>>;
	// Files only: a folder changes whenever it is renamed or moved, which is not "worked on".
	listRecentFiles(query: TypedViewQuery<TimeSortKey>): Promise<ReadonlyArray<LocatedEntry<TimeSortKey>>>;
	// Files with at least one active share link, by name.
	listShared(query: TypedViewQuery<NodeSortKey>): Promise<ReadonlyArray<LocatedEntry<NodeSortKey>>>;
	// How many items of each kind one of the views above holds, over every page.
	countTypes(ownerId: UserId, view: TypedView): Promise<ItemTypeCounts>;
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
