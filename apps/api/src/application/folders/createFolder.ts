import { MAX_ITEMS_PER_USER, type NodeId, type NodeName, type UserId } from '@archeion/shared';

import type { Folder } from '../../domain/nodes/node';
import type { NodeEventLog } from '../activity/nodeEventLog';
import type { NodeRepository } from '../nodes/nodeRepository';

export type CreateFolderInput = {
	readonly ownerId: UserId;
	readonly parentId: NodeId;
	readonly name: NodeName;
};

export type CreateFolder = (input: CreateFolderInput) => Promise<Folder>;

export type CreateFolderDependencies = {
	readonly nodes: NodeRepository;
	readonly events: NodeEventLog;
};

export function buildCreateFolder({ nodes, events }: CreateFolderDependencies): CreateFolder {
	return async function createFolder(input: CreateFolderInput): Promise<Folder> {
		const folder = await nodes.createFolder({ ...input, itemLimit: MAX_ITEMS_PER_USER });

		await events.record({ kind: 'created', ownerId: input.ownerId, nodeId: folder.id, name: folder.name });

		return folder;
	};
}
