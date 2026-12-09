import type { ItemType, UserId } from '@archeion/shared';

import { readPage, type LocatedPage } from '../shared/locatedPage';
import type { DriveViews } from './driveViews';
import { decodeTimeCursor, encodeTimeCursor } from './timeCursor';

export type ListStarredInput = {
	readonly ownerId: UserId;
	readonly type: ItemType | null;
	readonly cursor: string | null;
	readonly limit: number;
};

export type ListStarred = (input: ListStarredInput) => Promise<LocatedPage>;

export function buildListStarred(views: DriveViews): ListStarred {
	return async function listStarred(input: ListStarredInput): Promise<LocatedPage> {
		return readPage({
			cursor: input.cursor,
			limit: input.limit,
			decode: decodeTimeCursor,
			fetch: (after, limit) => views.listStarred({ ownerId: input.ownerId, type: input.type, after, limit }),
			cursorOf: (last) => encodeTimeCursor(last.sortKey),
		});
	};
}
