import type { NameConflictChoice, NodeId, NodeName, UploadLinkId, UserId } from '@archeion/shared';

import type { StoredFile } from '../../domain/nodes/node';
import type { StorageKey } from '../../domain/nodes/storageKey';
import type { ReservationRefusal } from '../account/usageReservations';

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

// The pending upload, or why there is none: the parent is not the owner's open folder, the name is
// not one it may take, or the account cannot take it.
export type PendingUploadCreation =
	| { readonly status: 'created'; readonly upload: PendingUpload }
	| { readonly status: 'targetNotFound' }
	// Asked to replace what holds the name, which is not a checked file.
	| { readonly status: 'taken' }
	| ReservationRefusal;

export type UploadRecord = PendingUpload | { readonly status: 'ready'; readonly file: StoredFile };

// What completing an upload made: a file of its own, or the new content of the file it replaces.
export type PublishedUpload = { readonly kind: 'created' | 'updated'; readonly file: StoredFile };

// The upload published; no longer pending (another request completed it first); or the file it
// replaces changed after the upload started, and nothing changed.
export type ReadyMarking =
	{ readonly status: 'ready'; readonly published: PublishedUpload } | { readonly status: 'notFound' } | { readonly status: 'changed' };

export type MarkReadyInput = {
	readonly ownerId: UserId;
	readonly uploadId: NodeId;
	readonly contentType: string;
	// Earlier contents kept when the upload replaces a file; the oldest past this are dropped.
	readonly maxVersions: number;
};

export interface UploadRepository {
	// Inside the owner's transaction: frees the owner's stale pending uploads, takes an item slot,
	// reserves the bytes and inserts the pending file. A refusal may have reserved them: the caller
	// throws, and the rollback gives them back. A name taken fails the transaction with NameConflictError.
	createPending(upload: NewUpload): Promise<PendingUploadCreation>;
	findOwned(ownerId: UserId, uploadId: NodeId): Promise<UploadRecord | null>;
	// Inside the owner's transaction. Moves the reserved bytes to the used ones. An upload that replaces a file becomes that file's
	// content instead, the old one kept as a version (its slot is given back); if the file is gone
	// meanwhile, the upload becomes a file of its own, under a free name. Versions dropped past
	// `maxVersions` are queued in object_deletions.
	markReady(input: MarkReadyInput): Promise<ReadyMarking>;
	// Queues the object a completion published for an upload that was no longer there to take it,
	// unless a row still holds its key (a retry, or the upload still waiting in the trash).
	releaseUnheldObject(ownerId: UserId, storageKey: StorageKey): Promise<void>;
	// Inside the owner's transaction. Deletes a pending upload and gives its slot and bytes back, and
	// its link's slot when it came through one; its key is queued, in case a completion already
	// published its bytes. False when it was no longer pending: made ready, or already gone.
	discard(ownerId: UserId, uploadId: NodeId): Promise<boolean>;
	// Frees what the owner's pending uploads this long past their expiry hold, their links' slots
	// included.
	releaseStale(ownerId: UserId, staleAfterSeconds: number): Promise<void>;
	// The owners with a pending upload this long past its expiry, for the worker to release.
	listOwnersWithStaleUploads(staleAfterSeconds: number): Promise<ReadonlyArray<UserId>>;
}
