import type { HighlightPart, ItemType, NodeId, SearchType, SharedSummary, SizeRange, UserId } from '@archeion/shared';

import type { NodeSortKey } from '../nodes/nodeRepository';
import type { ItemTypeCounts } from '../shared/itemTypeCounts';
import type { LocatedEntry, TimeSortKey, ViewQuery } from '../shared/located';

export type SearchArea =
	| { readonly kind: 'everywhere' }
	| { readonly kind: 'folder'; readonly folderId: NodeId }
	| { readonly kind: 'shared' }
	| { readonly kind: 'starred' };

// By name or inside files alike; null for no narrowing.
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

export type ContentMatch = LocatedEntry<null> & {
	readonly snippet: ReadonlyArray<HighlightPart>;
};

// `takenAt` is null when the EXIF has none, and the upload's date sorts it then.
export type PhotoEntry = LocatedEntry<TimeSortKey> & {
	readonly takenAt: Date | null;
};

export type TypedView = 'starred' | 'recent' | 'shared';

export type TypedViewQuery<TSortKey> = ViewQuery<TSortKey> & {
	// Null for every item.
	readonly type: ItemType | null;
};

export type SearchViewQuery = ViewQuery<NodeSortKey> & {
	readonly text: string;
	readonly scope: SearchArea;
	readonly type: SearchType | null;
	readonly modifiedSince: Date | null;
	readonly size: SizeRange | null;
};

/** Each is scoped to the owner and leaves out the root, the trash and pending uploads. */
export interface DriveViews {
	listStarred(query: TypedViewQuery<TimeSortKey>): Promise<ReadonlyArray<LocatedEntry<TimeSortKey>>>;
	// Files only: a folder changes whenever it is renamed or moved, which is not "worked on".
	listRecentFiles(query: TypedViewQuery<TimeSortKey>): Promise<ReadonlyArray<LocatedEntry<TimeSortKey>>>;
	// By name.
	listShared(query: TypedViewQuery<NodeSortKey>): Promise<ReadonlyArray<LocatedEntry<NodeSortKey>>>;
	// Over every page.
	countTypes(ownerId: UserId, view: TypedView): Promise<ItemTypeCounts>;
	// How many files have a working link, and how many of those stop working before `soon`.
	summarizeShared(ownerId: UserId, soon: Date): Promise<SharedSummary>;
	// Newest first by the date taken or uploaded.
	listPhotos(query: ViewQuery<TimeSortKey>): Promise<ReadonlyArray<PhotoEntry>>;
	// Ignoring case, folders first and by name.
	search(query: SearchViewQuery): Promise<ReadonlyArray<LocatedEntry<NodeSortKey>>>;
	// Closest first.
	searchSimilarNames(ownerId: UserId, text: string, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>>;
	// Best match first; only text read from their current content.
	searchContent(query: ContentSearchQuery): Promise<ReadonlyArray<ContentMatch>>;
}
