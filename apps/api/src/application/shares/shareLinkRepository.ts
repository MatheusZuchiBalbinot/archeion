import type { NodeId, ShareLinkId, UserId } from '@archeion/shared';

import type { StoredFile } from '../../domain/nodes/node';

export type ShareLink = {
	readonly id: ShareLinkId;
	readonly fileId: NodeId;
	readonly expiresAt: Date;
	readonly createdAt: Date;
};

export type NewShareLink = {
	readonly fileId: NodeId;
	readonly createdBy: UserId;
	readonly tokenHash: string;
	readonly expiresInSeconds: number;
};

export type RevokeOutcome = 'revoked' | 'alreadyRevoked' | 'notFound';

export interface ShareLinkRepository {
	// Holds the owner's lock, the one moving to the trash takes too: a link cannot be made for a
	// file while that file goes to the trash, and so escape the revocation (PLAN.md, Fase 9).
	runExclusive<T>(ownerId: UserId, work: (transaction: ShareLinkTransaction) => Promise<T>): Promise<T>;
	// Links neither revoked nor expired, newest first.
	listActive(ownerId: UserId, fileId: NodeId): Promise<ReadonlyArray<ShareLink>>;
	revoke(ownerId: UserId, linkId: ShareLinkId): Promise<RevokeOutcome>;
	// The file behind an active link, if it is still a ready file outside the trash.
	findSharedFile(tokenHash: string): Promise<StoredFile | null>;
}

export interface ShareLinkTransaction {
	findOwnedFile(fileId: NodeId): Promise<StoredFile | null>;
	countActive(fileId: NodeId): Promise<number>;
	create(link: NewShareLink): Promise<ShareLink>;
}
