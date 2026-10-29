import type { NameConflictChoice, NodeId, NodeName, UserId } from '@archeion/shared';

import type { StorageKey } from '../../domain/files/storageKey';
import type { StoredFile } from '../../domain/nodes/node';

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
};

export type PendingUpload = {
	readonly status: 'pending';
	readonly id: NodeId;
	readonly name: string;
	readonly sizeBytes: number;
	readonly storageKey: StorageKey;
	readonly expiresAt: Date;
};

export type UploadRecord = PendingUpload | { readonly status: 'ready'; readonly file: StoredFile };

export type MarkReadyInput = {
	readonly ownerId: UserId;
	readonly uploadId: NodeId;
	readonly contentType: string;
};

export interface UploadRepository {
	// In one transaction: frees the owner's stale pending uploads, takes an item slot, reserves
	// the bytes and inserts the pending file. Throws ItemLimitReachedError, QuotaExceededError,
	// NotFoundError (the parent is not the owner's folder) or NameConflictError, and then changes
	// nothing.
	createPending(upload: NewUpload): Promise<PendingUpload>;
	findOwned(ownerId: UserId, uploadId: NodeId): Promise<UploadRecord | null>;
	// Moves the reserved bytes to the used ones. Null when the upload was no longer pending
	// (another request completed it first).
	markReady(input: MarkReadyInput): Promise<StoredFile | null>;
	// Deletes a pending upload and gives its slot and bytes back.
	discard(ownerId: UserId, uploadId: NodeId): Promise<void>;
}
