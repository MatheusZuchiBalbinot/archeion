import type { AlbumLinkId, CollectionId, UserId } from '@archeion/shared';

export type AlbumLink = {
	readonly id: AlbumLinkId;
	readonly expiresAt: Date;
	readonly createdAt: Date;
	readonly hasPassword: boolean;
	readonly accessCount: number;
	readonly lastAccessedAt: Date | null;
};

export type NewAlbumLink = {
	readonly ownerId: UserId;
	readonly collectionId: CollectionId;
	readonly tokenHash: string;
	readonly expiresInSeconds: number;
	readonly passwordHash: string | null;
};

// The album behind a token while its link works: the collection, its owner, and the password.
export type SharedAlbum = {
	readonly linkId: AlbumLinkId;
	readonly collectionId: CollectionId;
	readonly name: string;
	readonly ownerId: UserId;
	readonly passwordHash: string | null;
};

export type AlbumLinkRevokeOutcome = 'revoked' | 'alreadyRevoked' | 'notFound';

export type AlbumAccessOutcome = 'counted' | 'quiet' | 'inactive';

export type AlbumLinkCreation = { status: 'created'; link: AlbumLink } | { status: 'collectionNotFound' } | { status: 'limitReached' };

export interface AlbumLinkRepository {
	// Holds the collection's row while it counts and adds, so two at once cannot pass the limit.
	create(link: NewAlbumLink, maxActive: number): Promise<AlbumLinkCreation>;
	// Neither revoked nor expired, newest first; null when the collection is not the owner's.
	listActive(ownerId: UserId, collectionId: CollectionId): Promise<ReadonlyArray<AlbumLink> | null>;
	revoke(ownerId: UserId, linkId: AlbumLinkId): Promise<AlbumLinkRevokeOutcome>;
	findShared(tokenHash: string): Promise<SharedAlbum | null>;
	// Counts one opening, unless one was counted less than `quietMs` ago, in the statement that checks
	// the link still works: 'inactive' when it ended meanwhile.
	recordAccess(linkId: AlbumLinkId, quietMs: number): Promise<AlbumAccessOutcome>;
}
