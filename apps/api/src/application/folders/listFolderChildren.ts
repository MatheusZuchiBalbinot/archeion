import type { NodeId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { DriveNode } from '../../domain/nodes/node';
import { decodeNodeCursor, encodeNodeCursor } from '../nodes/nodeCursor';
import type { NodeRepository } from '../nodes/nodeRepository';

export type ListFolderChildrenInput = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
	readonly cursor: string | undefined;
	readonly limit: number;
};

export type FolderChildrenPage = {
	readonly items: ReadonlyArray<DriveNode>;
	readonly nextCursor: string | null;
};

export type ListFolderChildren = (input: ListFolderChildrenInput) => Promise<FolderChildrenPage>;

export function buildListFolderChildren(nodes: NodeRepository): ListFolderChildren {
	return async function listFolderChildren(input: ListFolderChildrenInput): Promise<FolderChildrenPage> {
		const after = input.cursor === undefined ? null : decodeNodeCursor(input.cursor);
		const folder = await nodes.findOwnedFolder(input.ownerId, input.folderId);

		if (folder === null) {
			throw new NotFoundError('Folder not found');
		}

		// One extra row tells whether another page exists without a count query.
		const query = { ownerId: input.ownerId, parentId: input.folderId, after, limit: input.limit + 1 };
		const entries = await nodes.listChildren(query);
		const pageEntries = entries.slice(0, input.limit);
		const lastEntry = pageEntries.at(-1);
		const hasNextPage = entries.length > input.limit && lastEntry !== undefined;
		const nextCursor = hasNextPage ? encodeNodeCursor(lastEntry.sortKey) : null;

		return { items: pageEntries.map((entry) => entry.node), nextCursor };
	};
}
