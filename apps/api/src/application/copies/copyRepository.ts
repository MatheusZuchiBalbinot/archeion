import type { CopyJob, CopyJobId, NodeId, UserId } from '@archeion/shared';

import type { Folder } from '../../domain/nodes/node';
import type { StorageKey } from '../../domain/nodes/storageKey';

export type NewFileCopy = CopyLimits & {
	readonly ownerId: UserId;
	readonly fileId: NodeId;
	readonly storageKey: StorageKey;
};

// A file's copy holding its name, its slot and its bytes, until its object is copied.
export type PendingCopy = {
	readonly id: NodeId;
	readonly sourceStorageKey: StorageKey;
	readonly storageKey: StorageKey;
	readonly contentType: string;
};

export type NewFolderCopy = CopyLimits & {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
	// The most subfolders and files one copy takes.
	readonly maxItems: number;
	// A key of its own for each file copied.
	readonly newStorageKey: () => StorageKey;
};

export type FolderCopy = {
	readonly folder: Folder;
	readonly job: CopyJob;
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
	// The times it was taken, this one included.
	readonly attempts: number;
};

export type CopyItemOutcome = 'copied' | 'failed';

// What finishing a claimed item did: nothing, when another worker took the item since (`stale`); or
// counted it in its job, the last one closing the job (`done`).
export type CopyItemFinish = 'stale' | 'counted' | 'done';

export interface CopyRepository {
	// In one transaction: takes the slot and the bytes, and inserts the pending copy under the first
	// free "name (2)" beside the original. Throws NotFoundError (not a ready file of the owner's,
	// outside the trash), ItemLimitReachedError or QuotaExceededError, and then changes nothing.
	createFileCopy(copy: NewFileCopy): Promise<PendingCopy>;
	// In one transaction: the new folder beside the original under a free name, its subfolders as
	// they are, its files pending, and the job that copies them. Throws NotFoundError,
	// RootFolderImmutableError, CopyTooLargeError, ItemLimitReachedError or QuotaExceededError, and
	// then changes nothing.
	createFolderCopy(copy: NewFolderCopy): Promise<FolderCopy>;
	// Null when it is not the owner's.
	findJob(ownerId: UserId, jobId: CopyJobId): Promise<CopyJob | null>;
	// The oldest file waiting, claimed, with one more attempt counted; one claimed longer ago than
	// `reclaimAfterSeconds` (a worker that stopped) is taken again. Null when none waits.
	claimNextItem(reclaimAfterSeconds: number): Promise<ClaimedCopyItem | null>;
	// Counts the file in its job and lets it go, only while the claim is the item's latest; the job is
	// done with its last file.
	finishItem(item: ClaimedCopyItem, outcome: CopyItemOutcome): Promise<CopyItemFinish>;
}

// The limits a copy is held to, as an upload is: the item slots and the bytes of the quota.
type CopyLimits = {
	readonly itemLimit: number;
	readonly quotaBytes: number;
	// A pending copy past this is released as an abandoned upload would be.
	readonly expiresInSeconds: number;
};
