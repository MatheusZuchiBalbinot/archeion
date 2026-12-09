import type { CopyJob, CopyJobId, FolderColor, NodeId, UserId } from '@archeion/shared';

import type { PlannedFile, PlannedNode } from '../../domain/copies/folderCopyPlan';
import type { FolderTree } from '../../domain/copies/folderTree';
import type { Folder, StoredFile } from '../../domain/nodes/node';
import type { StorageKey } from '../../domain/nodes/storageKey';

export type CopyableFile = Pick<StoredFile, 'parentId' | 'name' | 'sizeBytes' | 'contentType' | 'storageKey'>;

export type FolderTreeQuery = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
	// One node past this is read, enough to refuse the copy.
	readonly maxItems: number;
};

export type NamePlace = {
	readonly ownerId: UserId;
	readonly parentId: NodeId;
};

export type NewFolder = NamePlace & {
	readonly name: string;
	readonly color: FolderColor | null;
};

export type PlannedNodes = {
	readonly ownerId: UserId;
	readonly nodes: ReadonlyArray<PlannedNode>;
	// A pending copy past this is released as an abandoned upload would be.
	readonly expiresInSeconds: number;
};

// A worker that stopped between making the file ready and recording it leaves it ready, to record.
export type ClaimedCopyItem = {
	readonly ownerId: UserId;
	readonly jobId: CopyJobId;
	readonly nodeId: NodeId;
	readonly folderId: NodeId;
	readonly sourceStorageKey: StorageKey;
	readonly storageKey: StorageKey;
	readonly contentType: string;
	readonly isReady: boolean;
	// This one included: only the latest claim may finish it.
	readonly attempts: number;
};

export type CopyItemOutcome = 'copied' | 'failed';

// `stale`: another worker took the item since, and nothing changed. `done`: the last item closed its job.
export type CopyItemFinish = 'stale' | 'counted' | 'done';

/** Inside the owner's transaction. A name taken fails the transaction with NameConflictError. */
export interface CopyNodes {
	// Null unless it is a ready file of the owner's, outside the trash.
	findCopyableFile(ownerId: UserId, fileId: NodeId): Promise<CopyableFile | null>;
	// Null unless it is a folder of the owner's, outside the trash.
	readFolderTree(query: FolderTreeQuery): Promise<FolderTree | null>;
	isNameTaken(place: NamePlace, name: string): Promise<boolean>;
	insertFolder(folder: NewFolder): Promise<Folder>;
	// In the order given, a node's parent before it; the files pending.
	insertNodes(planned: PlannedNodes): Promise<void>;
}

export interface CopyJobs {
	// With `totalFiles` 0 the job is created already done.
	create(ownerId: UserId, totalFiles: number): Promise<CopyJob>;
	// Wakes the worker at the commit.
	addItems(jobId: CopyJobId, files: ReadonlyArray<PlannedFile>): Promise<void>;
	// Null when it is not the owner's.
	find(ownerId: UserId, jobId: CopyJobId): Promise<CopyJob | null>;
}

// One file at a time.
export interface CopyItemQueue {
	// With one more attempt counted; one claimed longer ago than `reclaimAfterSeconds` (a worker that stopped) is taken
	// again.
	claimNext(reclaimAfterSeconds: number): Promise<ClaimedCopyItem | null>;
	// Inside the owner's transaction, and only while the claim is the item's latest; the last file closes the job.
	finish(item: ClaimedCopyItem, outcome: CopyItemOutcome): Promise<CopyItemFinish>;
}
