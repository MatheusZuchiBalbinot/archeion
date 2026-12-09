import type { ItemType, UserId } from '@archeion/shared';

import { decodeNodeCursor, encodeNodeCursor } from '../nodes/nodeCursor';
import { readPage, type LocatedPage } from '../shared/locatedPage';
import type { DriveViews } from './driveViews';

export type ListSharedInput = {
	readonly ownerId: UserId;
	readonly type: ItemType | null;
	readonly cursor: string | null;
	readonly limit: number;
};

export type ListShared = (input: ListSharedInput) => Promise<LocatedPage>;

export function buildListShared(views: DriveViews): ListShared {
	return async function listShared(input: ListSharedInput): Promise<LocatedPage> {
		return readPage({
			cursor: input.cursor,
			limit: input.limit,
			decode: decodeNodeCursor,
			fetch: (after, limit) => views.listShared({ ownerId: input.ownerId, type: input.type, after, limit }),
			cursorOf: (last) => encodeNodeCursor(last.sortKey),
		});
	};
}
