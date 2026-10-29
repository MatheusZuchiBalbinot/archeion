import type { UserId } from '@archeion/shared';

import { decodeNodeCursor, encodeNodeCursor } from '../nodes/nodeCursor';
import { toLocatedPage, type LocatedPage } from './locatedPage';
import type { NodeViews } from './nodeViews';

export type ListSharedInput = {
	readonly ownerId: UserId;
	readonly cursor: string | undefined;
	readonly limit: number;
};

export type ListShared = (input: ListSharedInput) => Promise<LocatedPage>;

export function buildListShared(views: NodeViews): ListShared {
	return async function listShared(input: ListSharedInput): Promise<LocatedPage> {
		const after = input.cursor === undefined ? null : decodeNodeCursor(input.cursor);
		const entries = await views.listShared({ ownerId: input.ownerId, after, limit: input.limit + 1 });

		return toLocatedPage(entries, input.limit, encodeNodeCursor);
	};
}
