import type { UserId } from '@archeion/shared';

import { toLocatedPage, type LocatedPage } from '../shared/locatedPage';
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
		const after = input.cursor === undefined ? null : decodeTimeCursor(input.cursor);
		const entries = await views.listPhotos({ ownerId: input.ownerId, after, limit: input.limit + 1 });

		return toLocatedPage(entries, input.limit, encodeTimeCursor);
	};
}
