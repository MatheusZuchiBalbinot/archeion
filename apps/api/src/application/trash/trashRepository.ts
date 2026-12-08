import type { ItemType, NodeId, TrashBatchId, TrashSort, UserId } from '@archeion/shared';

import type { DriveNode, Folder } from '../../domain/nodes/node';
import type { AuditLog } from '../shared/auditLog';
import type { EventPublisher } from '../shared/domainEvents';
import type { ItemTypeCounts } from '../shared/itemTypeCounts';
import type { NodeLocation } from '../shared/located';
import type { EndedLinks } from './endedLinks';

export type TrashBatch = {
	readonly id: TrashBatchId;
	// The item the person trashed, as it was: its parent may be gone since.
	readonly root: DriveNode;
	readonly trashedAt: Date;
};

// As the trash lists it: with the folder it goes back to, when that folder is still in the drive.
export type ListedTrashBatch = TrashBatch & {
	readonly origin: NodeLocation | null;
	// The bytes of the ready files the batch holds.
	readonly sizeBytes: number;
	// The sorted value as text, at the database's precision, for the next page's cursor.
	readonly sortValue: string;
};

export type TrashCursor = {
	readonly value: string;
	readonly id: TrashBatchId;
};

export type ListTrashQuery = {
	readonly ownerId: UserId;
	// Part of the name of what was trashed, or null for all.
	readonly text: string | null;
	// The kind of what was trashed, or null for all.
	readonly type: ItemType | null;
	readonly sort: TrashSort;
	readonly after: TrashCursor | null;
	readonly limit: number;
};

// Whatever holds a name in a folder: a folder, a file, or an upload still pending.
export type NameHolder = {
	readonly id: NodeId;
	readonly kind: 'folder' | 'file';
};

export type RestoreTarget = {
	readonly batchId: TrashBatchId;
	readonly parentId: NodeId;
	readonly name: string;
};

export type EmptiedTrash = {
	readonly removedItems: number;
};

// What a change to the trash writes in one transaction: the items, and the security trail of the links it ends.
export type TrashWithTrail = {
	readonly trash: TrashRepository;
	readonly auditLog: AuditLog;
	readonly events: EventPublisher;
};

export interface TrashRepository {
	// Runs `work` holding the owner's lock, like every move: trash, restore and empty never
	// interleave with each other, with moves, or with a creation in the folders involved.
	runExclusive<T>(ownerId: UserId, work: (transaction: TrashTransaction) => Promise<T>): Promise<T>;
	listBatches(query: ListTrashQuery): Promise<ReadonlyArray<ListedTrashBatch>>;
	// How many batches there are by the kind of what was trashed, among those whose name holds `text`.
	countBatchTypes(ownerId: UserId, text: string | null): Promise<ItemTypeCounts>;
	// Whoever has something in the trash since before `cutoff`, for the daily clean-up.
	listOwnersWithBatchesBefore(cutoff: Date): Promise<ReadonlyArray<UserId>>;
}

export type TrashedSubtree = {
	readonly batchId: TrashBatchId;
	readonly endedLinks: EndedLinks;
};

export interface TrashTransaction {
	findOwnedNode(nodeId: NodeId): Promise<DriveNode | null>;
	findVisibleFolder(folderId: NodeId): Promise<Folder | null>;
	findRootFolder(): Promise<Folder>;
	findBatch(batchId: TrashBatchId): Promise<TrashBatch | null>;
	findNameHolder(parentId: NodeId, name: string): Promise<NameHolder | null>;
	// Marks the node and its subtree as trashed, in a new batch, and ends the links inside it.
	trash(nodeId: NodeId): Promise<TrashedSubtree>;
	// How many links the batch's trashing ended: not those revoked by hand before it.
	countLinksEndedBy(batchId: TrashBatchId): Promise<number>;
	// Brings the whole batch back, its top item under `parentId` with `name`.
	restore(target: RestoreTarget): Promise<DriveNode>;
	// Deletes every trashed row, queues their objects for deletion and gives the slots and bytes back.
	emptyAll(): Promise<EmptiedTrash>;
	// The same, only for what went to the trash before `cutoff`.
	emptyBefore(cutoff: Date): Promise<EmptiedTrash>;
	// The same, only for these batches; one that is not the owner's, or is gone already, is left out.
	emptyBatches(batchIds: ReadonlyArray<TrashBatchId>): Promise<EmptiedTrash>;
}
