import { MAX_ITEMS_PER_USER, type NodeId, type NodeName, type UserId } from '@archeion/shared';

import type { Folder } from '../../domain/nodes/node';
import type { NodeRepository } from '../nodes/nodeRepository';

export type CreateFolderInput = {
	readonly ownerId: UserId;
	readonly parentId: NodeId;
	readonly name: NodeName;
};

export type CreateFolder = (input: CreateFolderInput) => Promise<Folder>;

export function buildCreateFolder(nodes: NodeRepository): CreateFolder {
	return async function createFolder(input: CreateFolderInput): Promise<Folder> {
		return nodes.createFolder({ ...input, itemLimit: MAX_ITEMS_PER_USER });
	};
}
