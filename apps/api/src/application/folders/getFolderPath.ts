import { NotFoundError } from '../../domain/errors';
import type { Folder } from '../../domain/nodes/node';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { OwnedFolder } from '../shared/ownedTarget';

export type GetFolderPath = (input: OwnedFolder) => Promise<ReadonlyArray<Folder>>;

export function buildGetFolderPath(nodes: NodeRepository): GetFolderPath {
	return async function getFolderPath(input: OwnedFolder): Promise<ReadonlyArray<Folder>> {
		const ancestry = await nodes.listAncestry(input.ownerId, input.folderId);

		if (ancestry.length === 0) {
			throw new NotFoundError('Folder not found');
		}

		return ancestry;
	};
}
