import type { NodeId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { Folder } from '../../domain/folders/folder';
import type { FolderRepository } from './folderRepository';

export type GetFolderPathInput = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
};

export type GetFolderPath = (input: GetFolderPathInput) => Promise<ReadonlyArray<Folder>>;

export function buildGetFolderPath(folders: FolderRepository): GetFolderPath {
	return async function getFolderPath(input: GetFolderPathInput): Promise<ReadonlyArray<Folder>> {
		const ancestry = await folders.listAncestry(input.ownerId, input.folderId);

		if (ancestry.length === 0) {
			throw new NotFoundError('Folder not found');
		}

		return ancestry;
	};
}
