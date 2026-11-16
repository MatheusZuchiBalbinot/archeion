import type { StorageTotals, UserId } from '@archeion/shared';

import type { LocatedEntry, NodeLocation } from '../shared/located';

// The space under one folder at the root, subfolders included; null for the root's own files.
export type FolderSpace = {
	readonly folder: NodeLocation | null;
	readonly bytes: number;
};

// What two files share when they are likely copies of each other.
export type CopyKey = string;

// For the storage page, each a short list without pagination.
export interface StorageReads {
	// The largest files.
	listLargestFiles(ownerId: UserId, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>>;
	// The files unchanged since a date, largest first.
	listStaleFiles(ownerId: UserId, unchangedSince: Date, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>>;
	// The files whose current content could not be read, largest first.
	listUnreadableFiles(ownerId: UserId, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>>;
	// The files sharing a copy key with another: the same content once the worker read both, the same
	// name (ignoring case) and size before. By size then key, so the files of one group come together.
	listPossibleDuplicates(ownerId: UserId, limit: number): Promise<ReadonlyArray<LocatedEntry<CopyKey>>>;
	// The space under each folder at the root, and the root's own files, largest first.
	spaceByTopFolder(ownerId: UserId, limit: number): Promise<ReadonlyArray<FolderSpace>>;
	// Over all the files, what the extra copies and the files unchanged since the date take.
	storageTotals(ownerId: UserId, unchangedSince: Date): Promise<StorageTotals>;
}
