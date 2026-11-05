import type { NodeId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { DriveNode } from '../../domain/nodes/node';
import { decodeChildrenCursor, encodeChildrenCursor } from '../nodes/childrenCursor';
import type { ChildrenFilter, ChildrenOrder, NodeRepository } from '../nodes/nodeRepository';
import { cutPage } from '../shared/locatedPage';

export type ListFolderChildrenInput = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
	readonly order: ChildrenOrder;
	// Empty for the whole folder (the tree, the move dialog); the page's filter otherwise.
	readonly filter: ChildrenFilter;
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
		const after = input.cursor === undefined ? null : decodeChildrenCursor(input.cursor, input.order);
		const folder = await nodes.findOwnedFolder(input.ownerId, input.folderId);

		if (folder === null) {
			throw new NotFoundError('Folder not found');
		}

		// One extra row tells whether another page exists without a count query.
		const query = { ownerId: input.ownerId, parentId: input.folderId, order: input.order, filter: input.filter, after, limit: input.limit + 1 };
		const page = cutPage(await nodes.listChildren(query), input.limit, (last) => encodeChildrenCursor(input.order, last.sortKey));

		return { items: page.items.map((entry) => entry.node), nextCursor: page.nextCursor };
	};
}
