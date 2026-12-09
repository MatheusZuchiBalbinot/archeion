import type { StorageTotals, UserId } from '@archeion/shared';

import type { LocatedEntry, NodeLocation } from '../shared/located';

// The space under one folder at the root, subfolders included; null for the root's own files.
export type FolderSpace = {
	readonly folder: NodeLocation | null;
	readonly bytes: number;
};

// What two files share when they are likely copies of each other.
export type CopyKey = string;

// Each a short list without pagination.
export interface StorageReads {
	listLargestFiles(ownerId: UserId, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>>;
	// Largest first.
	listStaleFiles(ownerId: UserId, unchangedSince: Date, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>>;
	// Largest first.
	listUnreadableFiles(ownerId: UserId, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>>;
	// The same content once the worker read both; before that, the same name (ignoring case) and size. By size then key,
	// so a group's files come together.
	listPossibleDuplicates(ownerId: UserId, limit: number): Promise<ReadonlyArray<LocatedEntry<CopyKey>>>;
	// Largest first.
	spaceByTopFolder(ownerId: UserId, limit: number): Promise<ReadonlyArray<FolderSpace>>;
	// Over all the files, what the extra copies and the files unchanged since the date take.
	storageTotals(ownerId: UserId, unchangedSince: Date): Promise<StorageTotals>;
}
