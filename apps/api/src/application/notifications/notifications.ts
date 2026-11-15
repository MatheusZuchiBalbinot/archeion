import { MS_PER_DAY, type NodeLocation } from '@archeion/shared';

import type { LocatedEntry } from '../shared/located';
import type { AlbumOpenings, DueDocument, EndingUploadLink, ExpiringLink, FilesReceived, LinkOpenings } from './notificationReads';

export type Notification =
	| { readonly kind: 'linkOpened'; readonly item: LocatedEntry<null>; readonly count: number; readonly at: Date }
	| { readonly kind: 'filesReceived'; readonly folder: NodeLocation; readonly count: number; readonly at: Date }
	| {
			readonly kind: 'albumOpened';
			readonly collection: AlbumOpenings['collection'];
			readonly count: number;
			readonly at: Date;
	  }
	| { readonly kind: 'linkExpiring'; readonly item: LocatedEntry<null>; readonly at: Date }
	| { readonly kind: 'documentDue'; readonly item: LocatedEntry<null>; readonly dueDate: string; readonly at: Date }
	| {
			readonly kind: 'uploadLinkEnding';
			readonly folder: NodeLocation;
			readonly filesReceived: number;
			readonly at: Date;
	  };

export type NotificationSources = {
	readonly openings: ReadonlyArray<LinkOpenings>;
	readonly received: ReadonlyArray<FilesReceived>;
	readonly albums: ReadonlyArray<AlbumOpenings>;
	readonly expiring: ReadonlyArray<ExpiringLink>;
	readonly endingUploads: ReadonlyArray<EndingUploadLink>;
	readonly dueDocuments: ReadonlyArray<DueDocument>;
};

// How far ahead a link's end is worth a notice.
export const EXPIRING_NOTICE_MS = MS_PER_DAY;

// How far ahead a due date is worth a notice: time to pay without a hurry.
export const DUE_NOTICE_DAYS = 3;

/**
 * The notifications, the links about to end and the bills about to fall due first (they ask for
 * something to be done), then what happened, newest first.
 */
export function buildNotifications(sources: NotificationSources): ReadonlyArray<Notification> {
	const ending = sources.endingUploads.map(endingUploadNotice);
	const due = sources.dueDocuments.map(dueNotice);
	const expiring = [...sources.expiring.map(expiringNotice), ...ending, ...due].toSorted((left, right) => left.at.getTime() - right.at.getTime());
	const openings = sources.openings.map(openingNotice);
	const received = sources.received.map(receivedNotice);
	const albums = sources.albums.map(albumNotice);
	const happened = [...openings, ...received, ...albums].toSorted((left, right) => right.at.getTime() - left.at.getTime());

	return [...expiring, ...happened];
}

function expiringNotice(link: ExpiringLink): Notification {
	return { kind: 'linkExpiring', item: link, at: link.expiresAt };
}

// The day it falls due, at the start of the day.
function dueNotice({ dueDate, ...item }: DueDocument): Notification {
	const at = new Date(`${dueDate}T00:00:00.000Z`);

	return { kind: 'documentDue', item, dueDate, at };
}

function endingUploadNotice(link: EndingUploadLink): Notification {
	return { kind: 'uploadLinkEnding', folder: link.folder, filesReceived: link.filesReceived, at: link.expiresAt };
}

function openingNotice(opened: LinkOpenings): Notification {
	return { kind: 'linkOpened', item: opened, count: opened.count, at: opened.lastAt };
}

function receivedNotice(batch: FilesReceived): Notification {
	return { kind: 'filesReceived', folder: batch.folder, count: batch.count, at: batch.lastAt };
}

function albumNotice(album: AlbumOpenings): Notification {
	return { kind: 'albumOpened', collection: album.collection, count: album.count, at: album.lastAt };
}
