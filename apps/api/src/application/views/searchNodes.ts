import type { SearchType, SizeRange, UserId } from '@archeion/shared';

import { decodeNodeCursor, encodeNodeCursor } from '../nodes/nodeCursor';
import type { NodeSortKey } from '../nodes/nodeRepository';
import type { LocatedEntry } from '../shared/located';
import { readPage, type LocatedPage, type PageRequest } from '../shared/locatedPage';
import type { DriveViews, SearchArea } from './driveViews';

export type SearchNodesInput = {
	readonly ownerId: UserId;
	readonly text: string;
	readonly scope: SearchArea;
	readonly type: SearchType | null;
	readonly modifiedSince: Date | null;
	readonly size: SizeRange | null;
	readonly cursor: string | undefined;
	readonly limit: number;
};

export type SearchNodes = (input: SearchNodesInput) => Promise<LocatedPage>;

export function buildSearchNodes(views: DriveViews): SearchNodes {
	return async function searchNodes(input: SearchNodesInput): Promise<LocatedPage> {
		const { ownerId, text, scope, type, modifiedSince, size } = input;
		const request: PageRequest<LocatedEntry<NodeSortKey>, NodeSortKey> = {
			cursor: input.cursor,
			limit: input.limit,
			decode: decodeNodeCursor,
			fetch: (after, limit) => views.search({ ownerId, text, scope, type, modifiedSince, size, after, limit }),
			cursorOf: (last) => encodeNodeCursor(last.sortKey),
		};

		return readPage(request);
	};
}
