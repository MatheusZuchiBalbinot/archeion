import { MAX_ITEMS_PER_USER, type NodeId, type NodeName, type UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { Folder } from '../../domain/folders/folder';
import type { FolderRepository } from './folderRepository';

export type CreateFolderInput = {
	readonly ownerId: UserId;
	readonly parentId: NodeId;
	readonly name: NodeName;
};

export type CreateFolder = (input: CreateFolderInput) => Promise<Folder>;

export function buildCreateFolder(folders: FolderRepository): CreateFolder {
	return async function createFolder(input: CreateFolderInput): Promise<Folder> {
		const parent = await folders.findOwned(input.ownerId, input.parentId);

		if (parent === null) {
			throw new NotFoundError('Parent folder not found');
		}

		return folders.create({ ...input, itemLimit: MAX_ITEMS_PER_USER });
	};
}
