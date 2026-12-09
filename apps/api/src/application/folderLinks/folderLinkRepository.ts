import type { FolderLinkId, NodeId, UserId } from '@archeion/shared';

import type { Folder } from '../../domain/nodes/node';
import type { LinkCreation, LinkRevocation, LinkTrail } from '../links/linkLifecycle';

export type FolderLink = {
	readonly id: FolderLinkId;
	readonly folderId: NodeId;
	readonly createdAt: Date;
	readonly expiresAt: Date;
	readonly hasPassword: boolean;
	readonly accessCount: number;
	readonly lastAccessedAt: Date | null;
};

export type NewFolderLink = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
	readonly tokenHash: string;
	readonly expiresInSeconds: number;
	readonly passwordHash: string | null;
};

// The folder it opens, outside the trash, and its password.
export type SharedFolder = {
	readonly linkId: FolderLinkId;
	readonly ownerId: UserId;
	readonly folder: Folder;
	readonly passwordHash: string | null;
};

export type FolderLinksWithTrail = LinkTrail & {
	readonly folderLinks: FolderLinkRepository;
};

export interface FolderLinkRepository {
	// Inside the owner's transaction, which moving to the trash takes too, so no link is made for a folder on its way
	// there.
	create(link: NewFolderLink, maxActive: number): Promise<LinkCreation<FolderLink>>;
	// Neither revoked nor expired, newest first.
	listActive(ownerId: UserId, folderId: NodeId): Promise<ReadonlyArray<FolderLink>>;
	revoke(ownerId: UserId, linkId: FolderLinkId): Promise<LinkRevocation<null>>;
	findShared(tokenHash: string): Promise<SharedFolder | null>;
	// In the statement that checks the link still works: false when it ended meanwhile.
	recordAccess(linkId: FolderLinkId, quietMs: number): Promise<boolean>;
}
