import type { ItemType, UserId } from '@archeion/shared';

import type { LocatedEntry, TimeSortKey } from '../shared/located';
import { readPage, type LocatedPage, type PageRequest } from '../shared/locatedPage';
import type { DriveViews } from './driveViews';
import { decodeTimeCursor, encodeTimeCursor } from './timeCursor';

export type ListStarredInput = {
	readonly ownerId: UserId;
	readonly type: ItemType | null;
	readonly cursor: string | undefined;
	readonly limit: number;
};

export type ListStarred = (input: ListStarredInput) => Promise<LocatedPage>;

export function buildListStarred(views: DriveViews): ListStarred {
	return async function listStarred(input: ListStarredInput): Promise<LocatedPage> {
		const request: PageRequest<LocatedEntry<TimeSortKey>, TimeSortKey> = {
			cursor: input.cursor,
			limit: input.limit,
			decode: decodeTimeCursor,
			fetch: (after, limit) => views.listStarred({ ownerId: input.ownerId, type: input.type, after, limit }),
			cursorOf: (last) => encodeTimeCursor(last.sortKey),
		};

		return readPage(request);
	};
}
