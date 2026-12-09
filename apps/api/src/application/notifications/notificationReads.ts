import type { CollectionId, UserId } from '@archeion/shared';

import type { LocatedEntry, NodeLocation } from '../shared/located';

// Each list short and newest (or soonest) first.
export type LinkOpenings = LocatedEntry<null> & {
	readonly count: number;
	readonly lastAt: Date;
};

export type FilesReceived = {
	readonly folder: NodeLocation;
	readonly count: number;
	readonly lastAt: Date;
};

export type AlbumOpenings = {
	readonly collection: { readonly id: CollectionId; readonly name: string };
	readonly count: number;
	readonly lastAt: Date;
};

// The latest to end of the folder's upload links still working.
export type EndingUploadLink = {
	readonly folder: NodeLocation;
	readonly filesReceived: number;
	readonly expiresAt: Date;
};

// The file's last working link.
export type ExpiringLink = LocatedEntry<null> & {
	readonly expiresAt: Date;
};

export type DueDocument = LocatedEntry<null> & {
	readonly dueDate: string;
};

// Short lists without pagination, of items outside the trash.
export interface NotificationReads {
	listLinkOpenings(ownerId: UserId, since: Date, limit: number): Promise<ReadonlyArray<LinkOpenings>>;
	listFilesReceived(ownerId: UserId, since: Date, limit: number): Promise<ReadonlyArray<FilesReceived>>;
	listAlbumOpenings(ownerId: UserId, since: Date, limit: number): Promise<ReadonlyArray<AlbumOpenings>>;
	listExpiringLinks(ownerId: UserId, before: Date, limit: number): Promise<ReadonlyArray<ExpiringLink>>;
	listEndingUploadLinks(ownerId: UserId, before: Date, limit: number): Promise<ReadonlyArray<EndingUploadLink>>;
	// From and to are calendar days ("YYYY-MM-DD"), both included; soonest first.
	listDueDocuments(ownerId: UserId, from: string, to: string, limit: number): Promise<ReadonlyArray<DueDocument>>;
}
