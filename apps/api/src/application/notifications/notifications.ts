import { MS_PER_DAY, type NodeLocation } from '@archeion/shared';

import type { LocatedEntry } from '../shared/located';
import type { AlbumOpenings, DueDocument, EndingUploadLink, ExpiringLink, FilesReceived, LinkOpenings } from './notificationReads';

export type Notification =
	| { readonly kind: 'linkOpened'; readonly item: LocatedEntry<null>; readonly count: number; readonly at: Date; readonly isUnread: boolean }
	| { readonly kind: 'filesReceived'; readonly folder: NodeLocation; readonly count: number; readonly at: Date; readonly isUnread: boolean }
	| {
			readonly kind: 'albumOpened';
			readonly collection: AlbumOpenings['collection'];
			readonly count: number;
			readonly at: Date;
			readonly isUnread: boolean;
	  }
	| { readonly kind: 'linkExpiring'; readonly item: LocatedEntry<null>; readonly at: Date; readonly isUnread: boolean }
	| { readonly kind: 'documentDue'; readonly item: LocatedEntry<null>; readonly dueDate: string; readonly at: Date; readonly isUnread: boolean }
	| {
			readonly kind: 'uploadLinkEnding';
			readonly folder: NodeLocation;
			readonly filesReceived: number;
			readonly at: Date;
			readonly isUnread: boolean;
	  };

export type NotificationSources = {
	readonly openings: ReadonlyArray<LinkOpenings>;
	readonly received: ReadonlyArray<FilesReceived>;
	readonly albums: ReadonlyArray<AlbumOpenings>;
	readonly expiring: ReadonlyArray<ExpiringLink>;
	readonly endingUploads: ReadonlyArray<EndingUploadLink>;
	readonly dueDocuments: ReadonlyArray<DueDocument>;
	readonly seenAt: Date | null;
};

// How far ahead a link's end is worth a notice.
export const EXPIRING_NOTICE_MS = MS_PER_DAY;

// How far ahead a due date is worth a notice: time to pay without a hurry.
export const DUE_NOTICE_DAYS = 3;

/**
 * The notifications, the links about to end and the bills about to fall due first (they ask for
 * something to be done), then what
 * happened, newest first. New means after the person last looked; a link's end is new once it came
 * within the notice after that.
 */
export function buildNotifications(sources: NotificationSources): ReadonlyArray<Notification> {
	const { seenAt } = sources;
	const ending = sources.endingUploads.map((link) => endingUploadNotice(link, seenAt));
	const due = sources.dueDocuments.map((document) => dueNotice(document, seenAt));
	const expiring = [...sources.expiring.map((link) => expiringNotice(link, seenAt)), ...ending, ...due].toSorted(
		(left, right) => left.at.getTime() - right.at.getTime(),
	);
	const openings = sources.openings.map((opened) => openingNotice(opened, seenAt));
	const received = sources.received.map((batch) => receivedNotice(batch, seenAt));
	const albums = sources.albums.map((album) => albumNotice(album, seenAt));
	const happened = [...openings, ...received, ...albums].toSorted((left, right) => right.at.getTime() - left.at.getTime());

	return [...expiring, ...happened];
}

function expiringNotice(link: ExpiringLink, seenAt: Date | null): Notification {
	const comesDueAt = new Date(link.expiresAt.getTime() - EXPIRING_NOTICE_MS);

	return { kind: 'linkExpiring', item: link, at: link.expiresAt, isUnread: isNewSince(comesDueAt, seenAt) };
}

// The day it falls due, at the start of the day; new once it came within the notice after the last look.
function dueNotice({ dueDate, ...item }: DueDocument, seenAt: Date | null): Notification {
	const at = new Date(`${dueDate}T00:00:00.000Z`);
	const comesDueAt = new Date(at.getTime() - DUE_NOTICE_DAYS * MS_PER_DAY);

	return { kind: 'documentDue', item, dueDate, at, isUnread: isNewSince(comesDueAt, seenAt) };
}

function endingUploadNotice(link: EndingUploadLink, seenAt: Date | null): Notification {
	const comesDueAt = new Date(link.expiresAt.getTime() - EXPIRING_NOTICE_MS);

	return {
		kind: 'uploadLinkEnding',
		folder: link.folder,
		filesReceived: link.filesReceived,
		at: link.expiresAt,
		isUnread: isNewSince(comesDueAt, seenAt),
	};
}

function openingNotice(opened: LinkOpenings, seenAt: Date | null): Notification {
	return { kind: 'linkOpened', item: opened, count: opened.count, at: opened.lastAt, isUnread: isNewSince(opened.lastAt, seenAt) };
}

function receivedNotice(batch: FilesReceived, seenAt: Date | null): Notification {
	return { kind: 'filesReceived', folder: batch.folder, count: batch.count, at: batch.lastAt, isUnread: isNewSince(batch.lastAt, seenAt) };
}

function albumNotice(album: AlbumOpenings, seenAt: Date | null): Notification {
	return { kind: 'albumOpened', collection: album.collection, count: album.count, at: album.lastAt, isUnread: isNewSince(album.lastAt, seenAt) };
}

function isNewSince(at: Date, seenAt: Date | null): boolean {
	return seenAt === null || at > seenAt;
}
