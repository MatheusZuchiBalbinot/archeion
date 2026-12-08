import type { NodeId, ShareLinkId, UserId } from '@archeion/shared';

import type { StoredFile } from '../../domain/nodes/node';
import type { LinkCreation, LinkRevocation, LinkTrail } from '../links/linkLifecycle';
import type { EventPublisher } from '../shared/domainEvents';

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
	readonly ownerId: UserId;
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

// What a change to a share link writes in one transaction: the link, and its line of the trail.
export type ShareLinksWithTrail = LinkTrail & {
	readonly shares: ShareLinkRepository;
	readonly events: EventPublisher;
};

// A browser opening a link, by the digest of its visit cookie, and how long one access lasts it.
export type RecentVisit = {
	readonly visitHash: string;
	readonly quietMs: number;
};

export interface ShareLinkRepository {
	// Inside the owner's transaction (the one moving to the trash takes too, so a link cannot be made
	// for a file on its way to the trash): finds the file, counts its active links and adds this one.
	create(link: NewShareLink, maxActive: number): Promise<LinkCreation<ShareLink>>;
	// Links neither revoked nor expired, newest first.
	listActive(ownerId: UserId, fileId: NodeId): Promise<ReadonlyArray<ShareLink>>;
	// What it tells of a link it ended: the file, for its history.
	revoke(ownerId: UserId, linkId: ShareLinkId): Promise<LinkRevocation<{ readonly fileId: NodeId }>>;
	// A new end for a link still active (its token unchanged); null when there is no such active
	// link of the owner.
	extend(ownerId: UserId, linkId: ShareLinkId, expiresInSeconds: number): Promise<ShareLink | null>;
	// The link behind a token while it is active (not revoked, not expired, accesses left) and its
	// file a ready file outside the trash. A browser that took an access within the while still finds
	// a link it used up.
	findSharedLink(tokenHash: string, visit: RecentVisit | null): Promise<SharedLink | null>;
	// Counts one access, in the statement that checks one is left, unless this browser took one
	// within the while; one visit at a time, so a double click counts once. False when the link
	// expired, was revoked or gave its last access meanwhile.
	recordAccess(linkId: ShareLinkId, visit: RecentVisit): Promise<boolean>;
}
