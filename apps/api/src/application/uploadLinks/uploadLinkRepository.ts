import type { NodeId, UploadLinkId, UserId } from '@archeion/shared';

import type { Folder } from '../../domain/nodes/node';

export type UploadLink = {
	readonly id: UploadLinkId;
	readonly folderId: NodeId;
	readonly createdAt: Date;
	readonly expiresAt: Date;
	readonly hasPassword: boolean;
	readonly maxFiles: number;
	readonly filesReceived: number;
};

export type NewUploadLink = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
	readonly tokenHash: string;
	readonly expiresInSeconds: number;
	readonly passwordHash: string | null;
	readonly maxFiles: number;
};

// A link found by its token: not revoked, not expired, its folder outside the trash. It may have
// no files left: a file already started can still be completed.
export type OpenUploadLink = {
	readonly id: UploadLinkId;
	readonly ownerId: UserId;
	readonly folder: Folder;
	readonly passwordHash: string | null;
	readonly filesLeft: number;
	readonly expiresAt: Date;
};

export type RevokeUploadLinkOutcome = 'revoked' | 'alreadyRevoked' | 'notFound';

export type UploadLinkTransaction = {
	readonly findOwnedFolder: (folderId: NodeId) => Promise<Folder | null>;
	readonly countActive: (folderId: NodeId) => Promise<number>;
	readonly create: (link: NewUploadLink) => Promise<UploadLink>;
};

export interface UploadLinkRepository {
	// Under the owner's lock: two links made at once cannot pass the per-folder limit together.
	runExclusive<T>(ownerId: UserId, work: (transaction: UploadLinkTransaction) => Promise<T>): Promise<T>;
	// The links of the owner's folder that still take files, newest first.
	listActive(ownerId: UserId, folderId: NodeId): Promise<ReadonlyArray<UploadLink>>;
	revoke(ownerId: UserId, linkId: UploadLinkId): Promise<RevokeUploadLinkOutcome>;
	findOpen(tokenHash: string): Promise<OpenUploadLink | null>;
	// Counts a file against the limit in the same UPDATE that checks it; false when none is left.
	takeFileSlot(linkId: UploadLinkId): Promise<boolean>;
	// For a file that could not even start (no room left in the account, say).
	giveFileSlotBack(linkId: UploadLinkId): Promise<void>;
}
