import type { NodeId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { Folder } from '../../domain/folders/folder';
import { decodeFolderCursor, encodeFolderCursor } from './folderCursor';
import type { FolderRepository } from './folderRepository';

export type ListFolderChildrenInput = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
	readonly cursor: string | undefined;
	readonly limit: number;
};

export type FolderChildrenPage = {
	readonly items: ReadonlyArray<Folder>;
	readonly nextCursor: string | null;
};

export type ListFolderChildren = (input: ListFolderChildrenInput) => Promise<FolderChildrenPage>;

export function buildListFolderChildren(folders: FolderRepository): ListFolderChildren {
	return async function listFolderChildren(input: ListFolderChildrenInput): Promise<FolderChildrenPage> {
		const after = input.cursor === undefined ? null : decodeFolderCursor(input.cursor);
		const folder = await folders.findOwned(input.ownerId, input.folderId);

		if (folder === null) {
			throw new NotFoundError('Folder not found');
		}

		// One extra row tells whether another page exists without a count query.
		const query = { ownerId: input.ownerId, parentId: input.folderId, after, limit: input.limit + 1 };
		const entries = await folders.listChildren(query);
		const pageEntries = entries.slice(0, input.limit);
		const lastEntry = pageEntries.at(-1);
		const hasNextPage = entries.length > input.limit && lastEntry !== undefined;
		const nextCursor = hasNextPage ? encodeFolderCursor(lastEntry.sortKey) : null;

		return { items: pageEntries.map((entry) => entry.folder), nextCursor };
	};
}
