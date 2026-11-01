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

export interface AlbumLinkRepository {
	// Holds the collection's row while it counts and adds, so two at once cannot pass the limit.
	// Null when the collection is not the owner's; throws past the limit of active links.
	create(link: NewAlbumLink, maxActive: number): Promise<AlbumLink | null>;
	// Neither revoked nor expired, newest first; null when the collection is not the owner's.
	listActive(ownerId: UserId, collectionId: CollectionId): Promise<ReadonlyArray<AlbumLink> | null>;
	revoke(ownerId: UserId, linkId: AlbumLinkId): Promise<AlbumLinkRevokeOutcome>;
	findShared(tokenHash: string): Promise<SharedAlbum | null>;
	// Counts one opening, in the statement that checks the link still works: false when it ended meanwhile.
	recordAccess(linkId: AlbumLinkId): Promise<boolean>;
}
