import type { SearchType, SizeRange, UserId } from '@archeion/shared';

import { decodeNodeCursor, encodeNodeCursor } from '../nodes/nodeCursor';
import { toLocatedPage, type LocatedPage } from '../shared/locatedPage';
import type { DriveViews } from './driveViews';

export type SearchNodesInput = {
	readonly ownerId: UserId;
	readonly text: string;
	readonly type: SearchType | null;
	readonly modifiedSince: Date | null;
	readonly size: SizeRange | null;
	readonly cursor: string | undefined;
	readonly limit: number;
};

export type SearchNodes = (input: SearchNodesInput) => Promise<LocatedPage>;

export function buildSearchNodes(views: DriveViews): SearchNodes {
	return async function searchNodes(input: SearchNodesInput): Promise<LocatedPage> {
		const after = input.cursor === undefined ? null : decodeNodeCursor(input.cursor);
		const query = {
			ownerId: input.ownerId,
			text: input.text,
			type: input.type,
			modifiedSince: input.modifiedSince,
			size: input.size,
			after,
			limit: input.limit + 1,
		};
		const entries = await views.search(query);

		return toLocatedPage(entries, input.limit, encodeNodeCursor);
	};
}
