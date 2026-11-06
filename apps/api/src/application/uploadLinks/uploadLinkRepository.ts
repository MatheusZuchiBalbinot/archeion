import type { NodeId, UploadLinkId, UserId } from '@archeion/shared';

import type { Folder } from '../../domain/nodes/node';
import type { LinkCreation, LinkRevocation, LinkTrail } from '../links/linkLifecycle';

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

// What a change to an upload link writes in one transaction: the link, and its line of the trail.
export type UploadLinksWithTrail = LinkTrail & {
	readonly uploadLinks: UploadLinkRepository;
};

export interface UploadLinkRepository {
	// Inside the owner's transaction, so two links made at once cannot pass the per-folder limit
	// together: finds the folder, counts its links that still take files and adds this one.
	create(link: NewUploadLink, maxActive: number): Promise<LinkCreation<UploadLink>>;
	// The links of the owner's folder that still take files, newest first.
	listActive(ownerId: UserId, folderId: NodeId): Promise<ReadonlyArray<UploadLink>>;
	revoke(ownerId: UserId, linkId: UploadLinkId): Promise<LinkRevocation<null>>;
	findOpen(tokenHash: string): Promise<OpenUploadLink | null>;
	// Counts a file against the limit in the same UPDATE that checks it; false when none is left.
	takeFileSlot(linkId: UploadLinkId): Promise<boolean>;
	// For a file that could not even start (no room left in the account, say).
	giveFileSlotBack(linkId: UploadLinkId): Promise<void>;
}
