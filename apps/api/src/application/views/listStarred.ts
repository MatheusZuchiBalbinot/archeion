import type { UserId } from '@archeion/shared';

import { toLocatedPage, type LocatedPage } from './locatedPage';
import type { NodeViews } from './nodeViews';
import { decodeTimeCursor, encodeTimeCursor } from './timeCursor';

export type ListStarredInput = {
	readonly ownerId: UserId;
	readonly cursor: string | undefined;
	readonly limit: number;
};

export type ListStarred = (input: ListStarredInput) => Promise<LocatedPage>;

export function buildListStarred(views: NodeViews): ListStarred {
	return async function listStarred(input: ListStarredInput): Promise<LocatedPage> {
		const after = input.cursor === undefined ? null : decodeTimeCursor(input.cursor);
		const entries = await views.listStarred({ ownerId: input.ownerId, after, limit: input.limit + 1 });

		return toLocatedPage(entries, input.limit, encodeTimeCursor);
	};
}
