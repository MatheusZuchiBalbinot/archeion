import type {
	CollectionId,
	DocumentKind,
	DocumentSort,
	NodeEventKind,
	NodeId,
	SearchType,
	SharedSummary,
	SizeRange,
	StorageTotals,
	UserId,
} from '@archeion/shared';

import type { DriveNode } from '../../domain/nodes/node';
import type { HighlightPart } from '../../domain/search/highlight';
import type { NodeEvent } from '../activity/nodeEventLog';
import type { StoredFields } from '../documents/fileFieldsRepository';
import type { NodeSortKey } from '../nodes/nodeRepository';

// Newest first: when it was starred (Favorites) or last changed (Recent), then the id.
export type TimeSortKey = {
	readonly at: Date;
	readonly id: NodeId;
};

export type NodeLocation = {
	readonly id: NodeId;
	readonly name: string;
	readonly isRoot: boolean;
};

export type LocatedEntry<TSortKey> = {
	readonly node: DriveNode;
	readonly location: NodeLocation;
	// When the last of its active share links expires; null when it has none.
	readonly sharedUntil: Date | null;
	readonly sortKey: TSortKey;
};

export type ViewQuery<TSortKey> = {
	readonly ownerId: UserId;
	readonly after: TSortKey | null;
	readonly limit: number;
};

// The space under one folder at the root, subfolders included; null for the root's own files.
export type FolderSpace = {
	readonly folder: NodeLocation | null;
	readonly bytes: number;
};

// Events come newest first; the event's id breaks a tie in time.
export type ActivitySortKey = {
	readonly at: Date;
	readonly eventId: string;
};

export type ActivityViewQuery = ViewQuery<ActivitySortKey> & {
	// Only these kinds of events; null for all of them.
	readonly eventKinds: ReadonlyArray<NodeEventKind> | null;
};

// What happened, with the item it happened to as it is now.
export type ActivityEntry = LocatedEntry<ActivitySortKey> & {
	readonly event: NodeEvent;
};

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

// What the notifications are made of, each short and newest (or soonest) first:
// a file opened through its link, with how many times since a date;
export type LinkOpenings = LocatedEntry<null> & {
	readonly count: number;
	readonly lastAt: Date;
};

// files sent into a folder through an upload link since a date;
export type FilesReceived = {
	readonly folder: NodeLocation;
	readonly count: number;
	readonly lastAt: Date;
};

// a collection whose album links were opened since a date: the openings of those links, and the last;
export type AlbumOpenings = {
	readonly collection: { readonly id: CollectionId; readonly name: string };
	readonly count: number;
	readonly lastAt: Date;
};

// a folder whose upload link (the latest to end, of those still working) ends before a date;
export type EndingUploadLink = {
	readonly folder: NodeLocation;
	readonly filesReceived: number;
	readonly expiresAt: Date;
};

// a file whose last working link ends before a date.
export type ExpiringLink = LocatedEntry<null> & {
	readonly expiresAt: Date;
};

// Where a document sits in its list: the sorted value as text (its date, or its amount in cents),
// then the id. A document without that value sorts last.
export type DocumentSortKey = {
	readonly value: string;
	readonly id: NodeId;
};

export type DocumentViewQuery = ViewQuery<DocumentSortKey> & {
	readonly sort: DocumentSort;
	readonly kind: DocumentKind | null;
	// "YYYY-MM": the month of the document's own date.
	readonly month: string | null;
	readonly minAmountCents: number | null;
};

// A file with the fields read from its current content.
export type DocumentEntry = LocatedEntry<DocumentSortKey> & {
	readonly fields: StoredFields;
};

// Where an item sits in a collection: the person's own order, then the id.
export type CollectionSortKey = {
	readonly position: number;
	readonly id: NodeId;
};

export type CollectionItemsQuery = ViewQuery<CollectionSortKey> & {
	readonly collectionId: CollectionId;
};

export type SearchViewQuery = ViewQuery<NodeSortKey> & {
	readonly text: string;
	readonly type: SearchType | null;
	readonly modifiedSince: Date | null;
	readonly size: SizeRange | null;
};

/**
 * The views of the drive that cut across folders. Each is scoped to the owner and leaves out the
 * root, the trash and pending uploads.
 */
export interface NodeViews {
	listStarred(query: ViewQuery<TimeSortKey>): Promise<ReadonlyArray<LocatedEntry<TimeSortKey>>>;
	// Files only: a folder changes whenever it is renamed or moved, which is not "worked on".
	listRecentFiles(query: ViewQuery<TimeSortKey>): Promise<ReadonlyArray<LocatedEntry<TimeSortKey>>>;
	// Files with at least one active share link, by name.
	listShared(query: ViewQuery<NodeSortKey>): Promise<ReadonlyArray<LocatedEntry<NodeSortKey>>>;
	// The owner's files with fields read from their current content, newest date or largest amount first.
	listDocuments(query: DocumentViewQuery): Promise<ReadonlyArray<DocumentEntry>>;
	// The items of one of the owner's collections, folders first and by name.
	listCollectionItems(query: CollectionItemsQuery): Promise<ReadonlyArray<LocatedEntry<CollectionSortKey>>>;
	// Folders and files whose name contains the text, ignoring case, folders first and by name.
	search(query: SearchViewQuery): Promise<ReadonlyArray<LocatedEntry<NodeSortKey>>>;
	// The owner's images, newest first by the date taken or uploaded.
	listPhotos(query: ViewQuery<TimeSortKey>): Promise<ReadonlyArray<PhotoEntry>>;
	// What happened to the owner's items, newest first; items in the trash are left out.
	listActivity(query: ActivityViewQuery): Promise<ReadonlyArray<ActivityEntry>>;
	// Files whose read text matches, best match first; only text read from their current content.
	searchContent(query: ContentSearchQuery): Promise<ReadonlyArray<ContentMatch>>;
	// Names close to the text without containing it, closest first.
	searchSimilarNames(ownerId: UserId, text: string, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>>;
	// For the notifications, short lists without pagination, of items outside the trash:
	listLinkOpenings(ownerId: UserId, since: Date, limit: number): Promise<ReadonlyArray<LinkOpenings>>;
	listFilesReceived(ownerId: UserId, since: Date, limit: number): Promise<ReadonlyArray<FilesReceived>>;
	listAlbumOpenings(ownerId: UserId, since: Date, limit: number): Promise<ReadonlyArray<AlbumOpenings>>;
	listExpiringLinks(ownerId: UserId, before: Date, limit: number): Promise<ReadonlyArray<ExpiringLink>>;
	listEndingUploadLinks(ownerId: UserId, before: Date, limit: number): Promise<ReadonlyArray<EndingUploadLink>>;
	// For the storage page, each a short list without pagination:
	// the largest files;
	listLargestFiles(ownerId: UserId, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>>;
	// the files unchanged since a date, largest first;
	listStaleFiles(ownerId: UserId, unchangedSince: Date, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>>;
	// the files sharing a name (ignoring case) and a size with another, by size then name, so the
	// files of one group come together;
	listPossibleDuplicates(ownerId: UserId, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>>;
	// the space under each folder at the root, and the root's own files, largest first;
	spaceByTopFolder(ownerId: UserId, limit: number): Promise<ReadonlyArray<FolderSpace>>;
	// and, over all the files, what the extra copies and the files unchanged since the date take.
	storageTotals(ownerId: UserId, unchangedSince: Date): Promise<StorageTotals>;
	// How many files have a working link, and how many of those stop working before `soon`.
	summarizeShared(ownerId: UserId, soon: Date): Promise<SharedSummary>;
}
