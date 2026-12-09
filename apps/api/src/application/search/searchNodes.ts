import type { SearchType, SizeRange, UserId } from '@archeion/shared';

import { decodeNodeCursor, encodeNodeCursor } from '../nodes/nodeCursor';
import { readPage, type LocatedPage } from '../shared/locatedPage';
import type { DriveViews, SearchArea } from '../views/driveViews';

export type SearchNodesInput = {
	readonly ownerId: UserId;
	readonly text: string;
	readonly scope: SearchArea;
	readonly type: SearchType | null;
	readonly modifiedSince: Date | null;
	readonly size: SizeRange | null;
	readonly cursor: string | null;
	readonly limit: number;
};

export type SearchNodes = (input: SearchNodesInput) => Promise<LocatedPage>;

export function buildSearchNodes(views: DriveViews): SearchNodes {
	return async function searchNodes(input: SearchNodesInput): Promise<LocatedPage> {
		const { ownerId, text, scope, type, modifiedSince, size } = input;

		return readPage({
			cursor: input.cursor,
			limit: input.limit,
			decode: decodeNodeCursor,
			fetch: (after, limit) => views.search({ ownerId, text, scope, type, modifiedSince, size, after, limit }),
			cursorOf: (last) => encodeNodeCursor(last.sortKey),
		});
	};
}
