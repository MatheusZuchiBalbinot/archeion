import type { FolderColor, ItemType, NodeId, NodeName, SortDirection, SortField, UserId } from '@archeion/shared';

import type { DriveNode, Folder, StoredFile } from '../../domain/nodes/node';
import type { EventPublisher } from '../shared/domainEvents';

// Where a node sits in a listing by name: folders first, then the database's lowercase name,
// then the id.
export type NodeSortKey = {
	readonly kindOrder: number;
	readonly nameKey: string;
	readonly id: NodeId;
};

export type ChildrenOrder = {
	readonly field: SortField;
	readonly direction: SortDirection;
};

// Where a node sits in its folder's listing under an order: folders first, then the sorted
// field's value (as text, as the database wrote it), then the lowercase name and the id.
export type ChildrenSortKey = {
	readonly kindOrder: number;
	readonly value: string;
	readonly nameKey: string;
	readonly id: NodeId;
};

export type ChildEntry = {
	readonly node: DriveNode;
	readonly sortKey: ChildrenSortKey;
	// For a folder, how many items it holds itself (shown ones only); null for a file.
	readonly childCount: number | null;
};

export type NewFolder = {
	readonly ownerId: UserId;
	readonly parentId: NodeId;
	readonly name: NodeName;
	// The most items the owner may have; the new folder is refused when they already have that many.
	readonly itemLimit: number;
};

// The new folder, or why there is none: the parent is not the owner's open folder, or the owner is
// at the item limit.
export type FolderCreation =
	{ readonly status: 'created'; readonly folder: Folder } | { readonly status: 'targetNotFound' } | { readonly status: 'limitReached' };

// What a folder's listing is narrowed to; null leaves that side open.
export type ChildrenFilter = {
	readonly text: string | null;
	readonly type: ItemType | null;
};

// Every item of the folder: the tree, the move dialog, the assistant.
export const WHOLE_FOLDER: ChildrenFilter = { text: null, type: null };

// Folders first, then by name: how a folder reads to someone going through it.
export const BY_NAME: ChildrenOrder = { field: 'name', direction: 'asc' };

export type ListChildrenQuery = {
	readonly ownerId: UserId;
	readonly parentId: NodeId;
	readonly order: ChildrenOrder;
	readonly filter: ChildrenFilter;
	readonly after: ChildrenSortKey | null;
	readonly limit: number;
};

export type NodeChanges = {
	readonly name?: NodeName;
	readonly parentId?: NodeId;
};

/**
 * Folders and checked files. Every read is scoped to an owner: a node of someone else is not
 * found, and neither is an upload still pending.
 */
export interface NodeRepository {
	findOwnedFolder(ownerId: UserId, folderId: NodeId): Promise<Folder | null>;
	findOwnedFile(ownerId: UserId, fileId: NodeId): Promise<StoredFile | null>;
	// The same, for a file in the trash: what its owner may preview before restoring it.
	findOwnedTrashedFile(ownerId: UserId, fileId: NodeId): Promise<StoredFile | null>;
	// A folder or a checked file, whichever it is.
	findOwnedNode(ownerId: UserId, nodeId: NodeId): Promise<DriveNode | null>;
	// The ones of these the owner has outside the trash, in one read; the others are left out.
	findOwnedNodes(ownerId: UserId, nodeIds: ReadonlyArray<NodeId>): Promise<ReadonlyArray<DriveNode>>;
	// Which of these names the folder already holds, case aside: they would conflict there.
	findTakenNames(ownerId: UserId, folderId: NodeId, names: ReadonlyArray<string>): Promise<ReadonlySet<string>>;
	// Inside the owner's transaction. A refusal may have taken the slot: the caller throws, and the
	// rollback gives it back. A name the folder already holds fails the transaction with NameConflictError.
	createFolder(folder: NewFolder): Promise<FolderCreation>;
	listChildren(query: ListChildrenQuery): Promise<ReadonlyArray<ChildEntry>>;
	// From the root down to the folder; empty when the folder is not the owner's.
	listAncestry(ownerId: UserId, folderId: NodeId): Promise<ReadonlyArray<Folder>>;
	// Null when the node is not the owner's, is in the trash, or is the root (which has no star).
	setStarred(ownerId: UserId, nodeId: NodeId, isStarred: boolean): Promise<DriveNode | null>;
	// The nodes in the order given, or null, changing none, when one of them could not be starred alone.
	setManyStarred(ownerId: UserId, nodeIds: ReadonlyArray<NodeId>, isStarred: boolean): Promise<ReadonlyArray<DriveNode> | null>;
	// Null when the folder is not the owner's, is in the trash, or is the root.
	setFolderColor(ownerId: UserId, folderId: NodeId, color: FolderColor | null): Promise<Folder | null>;
}

// The owner's nodes under the owner's lock, which `transact` holds: two moves of the same owner never
// interleave (two crossed moves would otherwise build a cycle).
export interface NodeTransaction {
	findOwnedNode(nodeId: NodeId): Promise<DriveNode | null>;
	findOwnedFolder(folderId: NodeId): Promise<Folder | null>;
	isSelfOrDescendant(candidateId: NodeId, ancestorId: NodeId): Promise<boolean>;
	// A name the destination already holds fails the transaction with NameConflictError.
	update(nodeId: NodeId, changes: NodeChanges): Promise<DriveNode>;
}

// What a change to the drive's items writes in one transaction: the items, and the event that tells
// of the change.
export type NodeChange = {
	readonly nodes: NodeRepository;
	readonly lockedNodes: NodeTransaction;
	readonly events: EventPublisher;
};
