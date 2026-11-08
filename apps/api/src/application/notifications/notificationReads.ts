import type { CollectionId, UserId } from '@archeion/shared';

import type { LocatedEntry, NodeLocation } from '../shared/located';

// What the notifications are made of, each short and newest (or soonest) first:
// a file opened through its link, with how many times since a date;
export type LinkOpenings = LocatedEntry<null> & {
	readonly count: number;
	readonly lastAt: Date;
};

// files sent into a folder through an upload link since a date;
export type FilesReceived = {
	readonly folder: NodeLocation;
	readonly count: number;
	readonly lastAt: Date;
};

// a collection whose album links were opened since a date: the openings of those links, and the last;
export type AlbumOpenings = {
	readonly collection: { readonly id: CollectionId; readonly name: string };
	readonly count: number;
	readonly lastAt: Date;
};

// a folder whose upload link (the latest to end, of those still working) ends before a date;
export type EndingUploadLink = {
	readonly folder: NodeLocation;
	readonly filesReceived: number;
	readonly expiresAt: Date;
};

// a file whose last working link ends before a date.
export type ExpiringLink = LocatedEntry<null> & {
	readonly expiresAt: Date;
};

// a document whose due date falls between two days (a bill to pay soon).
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
