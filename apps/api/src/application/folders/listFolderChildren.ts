import type { NodeId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { DriveNode } from '../../domain/nodes/node';
import { decodeChildrenCursor, encodeChildrenCursor } from '../nodes/childrenCursor';
import type { ChildrenFilter, ChildrenOrder, NodeRepository } from '../nodes/nodeRepository';
import { readPage } from '../shared/locatedPage';

export type ListFolderChildrenInput = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
	readonly order: ChildrenOrder;
	// Empty for the whole folder (the tree, the move dialog).
	readonly filter: ChildrenFilter;
	readonly cursor: string | null;
	readonly limit: number;
};

export type FolderChildrenPage = {
	readonly items: ReadonlyArray<DriveNode>;
	readonly nextCursor: string | null;
	// By folder id.
	readonly childCounts: ReadonlyMap<NodeId, number>;
};

export type ListFolderChildren = (input: ListFolderChildrenInput) => Promise<FolderChildrenPage>;

export function buildListFolderChildren(nodes: NodeRepository): ListFolderChildren {
	return async function listFolderChildren(input: ListFolderChildrenInput): Promise<FolderChildrenPage> {
		const folder = await nodes.findOwnedFolder(input.ownerId, input.folderId);

		if (folder === null) {
			throw new NotFoundError('Folder not found');
		}

		const { ownerId, order, filter } = input;
		const page = await readPage({
			cursor: input.cursor,
			limit: input.limit,
			decode: (cursor) => decodeChildrenCursor(cursor, order),
			fetch: (after, limit) => nodes.listChildren({ ownerId, parentId: input.folderId, order, filter, after, limit }),
			cursorOf: (last) => encodeChildrenCursor(order, last.sortKey),
		});

		const childCounts = new Map(
			page.items.flatMap((entry) => (entry.childCount === null ? [] : [[entry.node.id, entry.childCount] as const])),
		);

		return { items: page.items.map((entry) => entry.node), nextCursor: page.nextCursor, childCounts };
	};
}
