import type { CopyJob, CopyJobId, FolderColor, NodeId, UserId } from '@archeion/shared';

import type { PlannedFile, PlannedNode } from '../../domain/copies/folderCopyPlan';
import type { FolderTree } from '../../domain/copies/folderTree';
import type { Folder, StoredFile } from '../../domain/nodes/node';
import type { StorageKey } from '../../domain/nodes/storageKey';

// A ready file outside the trash: what a file's copy copies.
export type CopyableFile = Pick<StoredFile, 'parentId' | 'name' | 'sizeBytes' | 'contentType' | 'storageKey'>;

export type FolderTreeQuery = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
	// One node past this is read, enough to refuse the copy.
	readonly maxItems: number;
};

// Where a name is looked for: a folder of one owner.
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

// A file of a folder's copy the worker took: its pending copy, and the object to copy into it. A
// worker that stopped between making the file ready and recording it leaves it ready, to record.
export type ClaimedCopyItem = {
	readonly ownerId: UserId;
	readonly jobId: CopyJobId;
	readonly nodeId: NodeId;
	// Where the copy appears, for the word to the owner's open pages.
	readonly folderId: NodeId;
	readonly sourceStorageKey: StorageKey;
	readonly storageKey: StorageKey;
	readonly contentType: string;
	readonly isReady: boolean;
	// The times it was taken, this one included: only the latest claim may finish it.
	readonly attempts: number;
};

export type CopyItemOutcome = 'copied' | 'failed';

// What finishing a claimed item did: nothing, when another worker took the item since (`stale`); or
// counted it in its job, the last one closing the job (`done`).
export type CopyItemFinish = 'stale' | 'counted' | 'done';

/**
 * The drive's nodes as a copy reads and writes them, inside the owner's transaction. A name taken
 * fails the transaction with NameConflictError.
 */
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

// The jobs that copy a folder's files in the background, as the person sees them.
export interface CopyJobs {
	// Done as it is made when there is no file to copy.
	create(ownerId: UserId, totalFiles: number): Promise<CopyJob>;
	// Queues the files for the worker, and wakes it at the commit.
	addItems(jobId: CopyJobId, files: ReadonlyArray<PlannedFile>): Promise<void>;
	// Null when it is not the owner's.
	find(ownerId: UserId, jobId: CopyJobId): Promise<CopyJob | null>;
}

// The worker's side of the jobs: one file at a time.
export interface CopyItemQueue {
	// The oldest file waiting, claimed, with one more attempt counted; one claimed longer ago than
	// `reclaimAfterSeconds` (a worker that stopped) is taken again. Null when none waits.
	claimNext(reclaimAfterSeconds: number): Promise<ClaimedCopyItem | null>;
	// Inside the owner's transaction: counts the file in its job and lets it go, only while the claim
	// is the item's latest; the job is done with its last file.
	finish(item: ClaimedCopyItem, outcome: CopyItemOutcome): Promise<CopyItemFinish>;
}
