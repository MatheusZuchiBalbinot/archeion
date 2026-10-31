import type { NodeId, ShareLinkId, UserId } from '@archeion/shared';

import type { StoredFile } from '../../domain/nodes/node';

export type ShareLink = {
	readonly id: ShareLinkId;
	readonly fileId: NodeId;
	readonly expiresAt: Date;
	readonly createdAt: Date;
	readonly hasPassword: boolean;
	readonly maxAccesses: number | null;
	readonly accessCount: number;
	readonly lastAccessedAt: Date | null;
};

export type NewShareLink = {
	readonly fileId: NodeId;
	readonly createdBy: UserId;
	readonly tokenHash: string;
	readonly expiresInSeconds: number;
	readonly passwordHash: string | null;
	readonly maxAccesses: number | null;
};

// An active link as its token finds it: the file, and the password hash to check against.
export type SharedLink = {
	readonly id: ShareLinkId;
	readonly file: StoredFile;
	readonly passwordHash: string | null;
};

export type RevokeOutcome =
	{ readonly status: 'revoked'; readonly fileId: NodeId } | { readonly status: 'alreadyRevoked' } | { readonly status: 'notFound' };

export interface ShareLinkRepository {
	// Holds the owner's lock, the one moving to the trash takes too: a link cannot be made for a
	// file while that file goes to the trash, and so escape the revocation.
	runExclusive<T>(ownerId: UserId, work: (transaction: ShareLinkTransaction) => Promise<T>): Promise<T>;
	// Links neither revoked nor expired, newest first.
	listActive(ownerId: UserId, fileId: NodeId): Promise<ReadonlyArray<ShareLink>>;
	revoke(ownerId: UserId, linkId: ShareLinkId): Promise<RevokeOutcome>;
	// The link behind a token while it is active (not revoked, not expired, accesses left) and its
	// file a ready file outside the trash.
	findSharedLink(tokenHash: string): Promise<SharedLink | null>;
	// Counts one access, in the same statement that checks one is left: false when the link expired,
	// was revoked or gave its last access meanwhile.
	recordAccess(linkId: ShareLinkId): Promise<boolean>;
}

export interface ShareLinkTransaction {
	findOwnedFile(fileId: NodeId): Promise<StoredFile | null>;
	countActive(fileId: NodeId): Promise<number>;
	create(link: NewShareLink): Promise<ShareLink>;
}
