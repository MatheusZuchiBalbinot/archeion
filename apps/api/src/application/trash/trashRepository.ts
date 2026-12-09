import type { ItemType, NodeId, TrashBatchId, TrashSort, UserId } from '@archeion/shared';

import type { DriveNode, Folder } from '../../domain/nodes/node';
import type { AuditLog } from '../shared/auditLog';
import type { EventPublisher } from '../shared/domainEvents';
import type { ItemTypeCounts } from '../shared/itemTypeCounts';
import type { NodeLocation } from '../shared/located';
import type { EndedLinks } from './endedLinks';

export type TrashBatch = {
	readonly id: TrashBatchId;
	// As it was: its parent may be gone since.
	readonly root: DriveNode;
	readonly trashedAt: Date;
};

// With the folder it goes back to, when that folder is still in the drive.
export type ListedTrashBatch = TrashBatch & {
	readonly origin: NodeLocation | null;
	// The ready files' bytes only.
	readonly sizeBytes: number;
	// At the database's precision, for the next page's cursor.
	readonly sortValue: string;
};

export type TrashCursor = {
	readonly value: string;
	readonly id: TrashBatchId;
};

export type ListTrashQuery = {
	readonly ownerId: UserId;
	// Null for all.
	readonly text: string | null;
	// Null for all.
	readonly type: ItemType | null;
	readonly sort: TrashSort;
	readonly after: TrashCursor | null;
	readonly limit: number;
};

// A folder, a file, or an upload still pending.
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

export type TrashWithTrail = {
	readonly lockedTrash: TrashTransaction;
	readonly auditLog: AuditLog;
	readonly events: EventPublisher;
};

export interface TrashRepository {
	listBatches(query: ListTrashQuery): Promise<ReadonlyArray<ListedTrashBatch>>;
	// Among those whose name holds `text`.
	countBatchTypes(ownerId: UserId, text: string | null): Promise<ItemTypeCounts>;
	// Whoever has something in the trash since before `cutoff`, for the daily clean-up.
	listOwnersWithBatchesBefore(cutoff: Date): Promise<ReadonlyArray<UserId>>;
}

export type TrashedSubtree = {
	readonly batchId: TrashBatchId;
	readonly endedLinks: EndedLinks;
};

// Under the owner's lock, which `transact` holds: trash, restore and empty never interleave with each other, with
// moves, or with a creation in the folders involved.
export interface TrashTransaction {
	findOwnedNode(nodeId: NodeId): Promise<DriveNode | null>;
	findVisibleFolder(folderId: NodeId): Promise<Folder | null>;
	findRootFolder(): Promise<Folder>;
	findBatch(batchId: TrashBatchId): Promise<TrashBatch | null>;
	findNameHolder(parentId: NodeId, name: string): Promise<NameHolder | null>;
	// In a new batch; ends the links inside it.
	trash(nodeId: NodeId): Promise<TrashedSubtree>;
	// Not those revoked by hand before it.
	countLinksEndedBy(batchId: TrashBatchId): Promise<number>;
	// Brings the whole batch back, its top item under `parentId` with `name`.
	restore(target: RestoreTarget): Promise<DriveNode>;
	// Queues their objects and gives the slots and bytes back.
	emptyAll(): Promise<EmptiedTrash>;
	// The same, only for what went to the trash before `cutoff`.
	emptyBefore(cutoff: Date): Promise<EmptiedTrash>;
	// One that is not the owner's, or is gone already, is left out.
	emptyBatches(batchIds: ReadonlyArray<TrashBatchId>): Promise<EmptiedTrash>;
}
