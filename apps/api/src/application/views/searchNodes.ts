import type { UserId } from '@archeion/shared';

import { decodeNodeCursor, encodeNodeCursor } from '../nodes/nodeCursor';
import { toLocatedPage, type LocatedPage } from './locatedPage';
import type { NodeViews } from './nodeViews';

export type SearchNodesInput = {
	readonly ownerId: UserId;
	readonly text: string;
	readonly cursor: string | undefined;
	readonly limit: number;
};

export type SearchNodes = (input: SearchNodesInput) => Promise<LocatedPage>;

export function buildSearchNodes(views: NodeViews): SearchNodes {
	return async function searchNodes(input: SearchNodesInput): Promise<LocatedPage> {
		const after = input.cursor === undefined ? null : decodeNodeCursor(input.cursor);
		const entries = await views.search({ ownerId: input.ownerId, text: input.text, after, limit: input.limit + 1 });

		return toLocatedPage(entries, input.limit, encodeNodeCursor);
	};
}
