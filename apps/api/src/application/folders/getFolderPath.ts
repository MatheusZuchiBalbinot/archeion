import type { NodeId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { Folder } from '../../domain/nodes/node';
import type { NodeRepository } from '../nodes/nodeRepository';

export type GetFolderPathInput = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
};

export type GetFolderPath = (input: GetFolderPathInput) => Promise<ReadonlyArray<Folder>>;

export function buildGetFolderPath(nodes: NodeRepository): GetFolderPath {
	return async function getFolderPath(input: GetFolderPathInput): Promise<ReadonlyArray<Folder>> {
		const ancestry = await nodes.listAncestry(input.ownerId, input.folderId);

		if (ancestry.length === 0) {
			throw new NotFoundError('Folder not found');
		}

		return ancestry;
	};
}
