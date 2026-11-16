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

// A working link as its token finds it: the folder it opens, outside the trash, and its password.
export type SharedFolder = {
	readonly linkId: FolderLinkId;
	readonly ownerId: UserId;
	readonly folder: Folder;
	readonly passwordHash: string | null;
};

// What a change to a folder link writes in one transaction: the link, and its line of the trail.
export type FolderLinksWithTrail = LinkTrail & {
	readonly folderLinks: FolderLinkRepository;
};

export interface FolderLinkRepository {
	// Inside the owner's transaction (the one moving to the trash takes it too, so no link is made for
	// a folder on its way there): finds the folder, counts its working links and adds this one.
	create(link: NewFolderLink, maxActive: number): Promise<LinkCreation<FolderLink>>;
	// Neither revoked nor expired, newest first.
	listActive(ownerId: UserId, folderId: NodeId): Promise<ReadonlyArray<FolderLink>>;
	revoke(ownerId: UserId, linkId: FolderLinkId): Promise<LinkRevocation<null>>;
	findShared(tokenHash: string): Promise<SharedFolder | null>;
	// Counts one opening, unless one was counted less than `quietMs` ago, in the statement that checks
	// the link still works: false when it ended meanwhile.
	recordAccess(linkId: FolderLinkId, quietMs: number): Promise<boolean>;
}
