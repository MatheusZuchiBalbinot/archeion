import type { FolderColor, ItemType, NodeId, NodeName, SortDirection, SortField, UserId } from '@archeion/shared';

import type { DriveNode, Folder, StoredFile } from '../../domain/nodes/node';
import type { EventPublisher } from '../shared/domainEvents';

// Folders first, then the database's lowercase name, then the id.
export type NodeSortKey = {
	readonly kindOrder: number;
	readonly nameKey: string;
	readonly id: NodeId;
};

export type ChildrenOrder = {
	readonly field: SortField;
	readonly direction: SortDirection;
};

// Folders first, then the sorted field's value as the database wrote it, then the lowercase name and the id.
export type ChildrenSortKey = {
	readonly kindOrder: number;
	readonly value: string;
	readonly nameKey: string;
	readonly id: NodeId;
};

export type ChildEntry = {
	readonly node: DriveNode;
	readonly sortKey: ChildrenSortKey;
	// Shown items only; null for a file.
	readonly childCount: number | null;
};

export type NewFolder = {
	readonly ownerId: UserId;
	readonly parentId: NodeId;
	readonly name: NodeName;
	readonly itemLimit: number;
};

// The parent is not the owner's open folder, or the owner is at the item limit.
export type FolderCreation =
	| { readonly status: 'created'; readonly folder: Folder }
	| { readonly status: 'targetNotFound' }
	| { readonly status: 'limitReached' };

// Null leaves that side open.
export type ChildrenFilter = {
	readonly text: string | null;
	readonly type: ItemType | null;
};

// Every item of the folder: the tree, the move dialog, the assistant.
export const WHOLE_FOLDER: ChildrenFilter = { text: null, type: null };

// How a folder reads to someone going through it.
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

/** Every read is scoped to an owner: a node of someone else is not found, and neither is an upload still pending. */
export interface NodeRepository {
	findOwnedFolder(ownerId: UserId, folderId: NodeId): Promise<Folder | null>;
	findOwnedFile(ownerId: UserId, fileId: NodeId): Promise<StoredFile | null>;
	// For a file in the trash: what its owner may preview before restoring it.
	findOwnedTrashedFile(ownerId: UserId, fileId: NodeId): Promise<StoredFile | null>;
	findOwnedNode(ownerId: UserId, nodeId: NodeId): Promise<DriveNode | null>;
	// Outside the trash, in one read; the others are left out.
	findOwnedNodes(ownerId: UserId, nodeIds: ReadonlyArray<NodeId>): Promise<ReadonlyArray<DriveNode>>;
	// Case aside: they would conflict there.
	findTakenNames(ownerId: UserId, folderId: NodeId, names: ReadonlyArray<string>): Promise<ReadonlySet<string>>;
	// Inside the owner's transaction. A refusal may have taken the slot: the caller throws, and the
	// rollback gives it back. A name the folder already holds fails the transaction with NameConflictError.
	createFolder(folder: NewFolder): Promise<FolderCreation>;
	listChildren(query: ListChildrenQuery): Promise<ReadonlyArray<ChildEntry>>;
	// Empty when the folder is not the owner's.
	listAncestry(ownerId: UserId, folderId: NodeId): Promise<ReadonlyArray<Folder>>;
	// Null when the node is not the owner's, is in the trash, or is the root (which has no star).
	setStarred(ownerId: UserId, nodeId: NodeId, isStarred: boolean): Promise<DriveNode | null>;
	// Null, changing none, when one of them could not be starred alone.
	setManyStarred(
		ownerId: UserId,
		nodeIds: ReadonlyArray<NodeId>,
		isStarred: boolean,
	): Promise<ReadonlyArray<DriveNode> | null>;
	// Null when the folder is not the owner's, is in the trash, or is the root.
	setFolderColor(ownerId: UserId, folderId: NodeId, color: FolderColor | null): Promise<Folder | null>;
}

// Under the owner's lock, which `transact` holds: two moves of the same owner never interleave, or two crossed moves
// could build a cycle.
export interface NodeTransaction {
	findOwnedNode(nodeId: NodeId): Promise<DriveNode | null>;
	findOwnedFolder(folderId: NodeId): Promise<Folder | null>;
	isSelfOrDescendant(candidateId: NodeId, ancestorId: NodeId): Promise<boolean>;
	// A name the destination already holds fails the transaction with NameConflictError.
	update(nodeId: NodeId, changes: NodeChanges): Promise<DriveNode>;
}

export type NodeChange = {
	readonly nodes: NodeRepository;
	readonly lockedNodes: NodeTransaction;
	readonly events: EventPublisher;
};
