import type { UserId } from '@archeion/shared';

import { decodeNodeCursor, encodeNodeCursor } from '../nodes/nodeCursor';
import { toLocatedPage, type LocatedPage } from '../shared/locatedPage';
import type { DriveViews } from './driveViews';

export type ListSharedInput = {
	readonly ownerId: UserId;
	readonly cursor: string | undefined;
	readonly limit: number;
};

export type ListShared = (input: ListSharedInput) => Promise<LocatedPage>;

export function buildListShared(views: DriveViews): ListShared {
	return async function listShared(input: ListSharedInput): Promise<LocatedPage> {
		const after = input.cursor === undefined ? null : decodeNodeCursor(input.cursor);
		const entries = await views.listShared({ ownerId: input.ownerId, after, limit: input.limit + 1 });

		return toLocatedPage(entries, input.limit, encodeNodeCursor);
	};
}
