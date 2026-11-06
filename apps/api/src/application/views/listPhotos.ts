import type { UserId } from '@archeion/shared';

import type { TimeSortKey } from '../shared/located';
import { readPage, type LocatedPage, type PageRequest } from '../shared/locatedPage';
import type { DriveViews, PhotoEntry } from './driveViews';
import { decodeTimeCursor, encodeTimeCursor } from './timeCursor';

export type ListPhotosInput = {
	readonly ownerId: UserId;
	readonly cursor: string | undefined;
	readonly limit: number;
};

export type ListPhotos = (input: ListPhotosInput) => Promise<LocatedPage<PhotoEntry>>;

export function buildListPhotos(views: DriveViews): ListPhotos {
	return async function listPhotos(input: ListPhotosInput): Promise<LocatedPage<PhotoEntry>> {
		const request: PageRequest<PhotoEntry, TimeSortKey> = {
			cursor: input.cursor,
			limit: input.limit,
			decode: decodeTimeCursor,
			fetch: (after, limit) => views.listPhotos({ ownerId: input.ownerId, after, limit }),
			cursorOf: (last) => encodeTimeCursor(last.sortKey),
		};

		return readPage(request);
	};
}
