import type { UserId } from '@archeion/shared';

import type { LocatedEntry, TimeSortKey } from '../shared/located';
import { readPage, type LocatedPage, type PageRequest } from '../shared/locatedPage';
import type { DriveViews } from './driveViews';
import { decodeTimeCursor, encodeTimeCursor } from './timeCursor';

export type ListRecentInput = {
	readonly ownerId: UserId;
	readonly cursor: string | undefined;
	readonly limit: number;
};

export type ListRecent = (input: ListRecentInput) => Promise<LocatedPage>;

export function buildListRecent(views: DriveViews): ListRecent {
	return async function listRecent(input: ListRecentInput): Promise<LocatedPage> {
		const request: PageRequest<LocatedEntry<TimeSortKey>, TimeSortKey> = {
			cursor: input.cursor,
			limit: input.limit,
			decode: decodeTimeCursor,
			fetch: (after, limit) => views.listRecentFiles({ ownerId: input.ownerId, after, limit }),
			cursorOf: (last) => encodeTimeCursor(last.sortKey),
		};

		return readPage(request);
	};
}
