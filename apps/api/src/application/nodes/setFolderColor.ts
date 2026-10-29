import type { FolderColor, NodeId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { Folder } from '../../domain/nodes/node';
import type { NodeRepository } from './nodeRepository';

export type SetFolderColorInput = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
	readonly color: FolderColor | null;
};

export type SetFolderColor = (input: SetFolderColorInput) => Promise<Folder>;

export function buildSetFolderColor(nodes: NodeRepository): SetFolderColor {
	return async function setFolderColor(input: SetFolderColorInput): Promise<Folder> {
		const folder = await nodes.setFolderColor(input.ownerId, input.folderId, input.color);

		if (folder === null) {
			throw new NotFoundError('Folder not found');
		}

		return folder;
	};
}
