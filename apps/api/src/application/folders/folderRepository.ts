import type { NodeId, NodeName, UserId } from '@archeion/shared';

import type { Folder } from '../../domain/folders/folder';

// Where a folder sits in its parent's listing: the database's lowercase name, then the id.
export type FolderSortKey = {
	readonly nameKey: string;
	readonly id: NodeId;
};

export type FolderEntry = {
	readonly folder: Folder;
	readonly sortKey: FolderSortKey;
};

export type NewFolder = {
	readonly ownerId: UserId;
	readonly parentId: NodeId;
	readonly name: NodeName;
	// The most items the owner may have; the new folder is refused when they already have that many.
	readonly itemLimit: number;
};

export type ListChildrenQuery = {
	readonly ownerId: UserId;
	readonly parentId: NodeId;
	readonly after: FolderSortKey | null;
	readonly limit: number;
};

export type FolderChanges = {
	readonly name?: NodeName;
	readonly parentId?: NodeId;
};

/**
 * Folder storage. Every read is scoped to an owner: a folder of someone else is not found.
 */
export interface FolderRepository {
	findOwned(ownerId: UserId, folderId: NodeId): Promise<Folder | null>;
	// Throws NameConflictError when the parent already has a folder with that name, and
	// ItemLimitReachedError when the owner is at the limit. Neither failure uses up a slot.
	create(folder: NewFolder): Promise<Folder>;
	listChildren(query: ListChildrenQuery): Promise<ReadonlyArray<FolderEntry>>;
	// From the root down to the folder; empty when the folder is not the owner's.
	listAncestry(ownerId: UserId, folderId: NodeId): Promise<ReadonlyArray<Folder>>;
	// Runs `work` in a transaction that holds the owner's lock, so that two moves of the same
	// owner never interleave (two crossed moves would otherwise build a cycle).
	runExclusive<T>(ownerId: UserId, work: (transaction: FolderTransaction) => Promise<T>): Promise<T>;
}

export interface FolderTransaction {
	findOwned(folderId: NodeId): Promise<Folder | null>;
	isSelfOrDescendant(candidateId: NodeId, ancestorId: NodeId): Promise<boolean>;
	// Throws NameConflictError when the destination already has a folder with that name.
	update(folderId: NodeId, changes: FolderChanges): Promise<Folder>;
}
