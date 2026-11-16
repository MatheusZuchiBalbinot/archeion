import type { NameConflictChoice, NodeId, NodeName, UploadLinkId, UserId } from '@archeion/shared';

import type { StoredFile } from '../../domain/nodes/node';
import type { StorageKey } from '../../domain/nodes/storageKey';

export type NewUpload = {
	readonly ownerId: UserId;
	readonly parentId: NodeId;
	readonly name: NodeName;
	readonly sizeBytes: number;
	readonly storageKey: StorageKey;
	readonly expiresInSeconds: number;
	readonly itemLimit: number;
	readonly quotaBytes: number;
	// Pending uploads of the owner this much past their expiry give their slot and bytes back.
	readonly staleAfterSeconds: number;
	readonly onConflict: NameConflictChoice;
	// Through a link without an account, or null for the owner's own.
	readonly uploadLinkId: UploadLinkId | null;
};

export type PendingUpload = {
	readonly status: 'pending';
	readonly id: NodeId;
	readonly parentId: NodeId;
	readonly name: string;
	readonly sizeBytes: number;
	readonly storageKey: StorageKey;
	readonly expiresAt: Date;
};

export type UploadRecord = PendingUpload | { readonly status: 'ready'; readonly file: StoredFile };

// What completing an upload made: a file of its own, or the new content of the file it replaces.
export type PublishedUpload = { readonly kind: 'created' | 'updated'; readonly file: StoredFile };

export type MarkReadyInput = {
	readonly ownerId: UserId;
	readonly uploadId: NodeId;
	readonly contentType: string;
	// Earlier contents kept when the upload replaces a file; the oldest past this are dropped.
	readonly maxVersions: number;
	// The history line a new file gets, committed with it: sent or copied by the owner, or received by
	// a link. None for a file copied inside a folder: the folder's own line tells of it.
	readonly newFileEvent: 'created' | 'received' | null;
};

export interface UploadRepository {
	// In one transaction: frees the owner's stale pending uploads, takes an item slot, reserves
	// the bytes and inserts the pending file. Throws ItemLimitReachedError, QuotaExceededError,
	// NotFoundError (the parent is not the owner's folder) or NameConflictError, and then changes
	// nothing.
	createPending(upload: NewUpload): Promise<PendingUpload>;
	findOwned(ownerId: UserId, uploadId: NodeId): Promise<UploadRecord | null>;
	// Moves the reserved bytes to the used ones. An upload that replaces a file becomes that file's
	// content instead, the old one kept as a version (its slot is given back); if the file is gone
	// meanwhile, the upload becomes a file of its own, under a free name. Versions dropped past
	// `maxVersions` are queued in object_deletions. Null when the upload was no longer pending
	// (another request completed it first). Throws VersionConflictError, changing nothing, when the
	// file it replaces changed after the upload started.
	markReady(input: MarkReadyInput): Promise<PublishedUpload | null>;
	// Queues the object a completion published for an upload that was no longer there to take it,
	// unless a row still holds its key (a retry, or the upload still waiting in the trash).
	releaseUnheldObject(ownerId: UserId, storageKey: StorageKey): Promise<void>;
	// Deletes a pending upload and gives its slot and bytes back, and its link's slot when it came
	// through one; its key is queued, in case a completion already published its bytes. False when it was no longer pending: made ready, or already gone.
	discard(ownerId: UserId, uploadId: NodeId): Promise<boolean>;
	// Frees what the owner's pending uploads this long past their expiry hold, their links' slots
	// included.
	releaseStale(ownerId: UserId, staleAfterSeconds: number): Promise<void>;
	// The owners with a pending upload this long past its expiry, for the worker to release.
	listOwnersWithStaleUploads(staleAfterSeconds: number): Promise<ReadonlyArray<UserId>>;
}
