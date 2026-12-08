import { MAX_ITEMS_PER_USER, type NodeId, type NodeName, type UserId } from '@archeion/shared';

import type { Folder } from '../../domain/nodes/node';
import type { NodeChange } from '../nodes/nodeRepository';
import type { Transact } from '../shared/transact';

export type CreateFolderInput = {
	readonly ownerId: UserId;
	readonly parentId: NodeId;
	readonly name: NodeName;
};

export type CreateFolder = (input: CreateFolderInput) => Promise<Folder>;

export type CreateFolderDependencies = {
	readonly transact: Transact<NodeChange>;
};

export function buildCreateFolder({ transact }: CreateFolderDependencies): CreateFolder {
	return async function createFolder(input: CreateFolderInput): Promise<Folder> {
		async function createWithEvent({ nodes, events }: NodeChange): Promise<Folder> {
			const folder = await nodes.createFolder({ ...input, itemLimit: MAX_ITEMS_PER_USER });

			await events.publish({ type: 'folder_created', ownerId: input.ownerId, folderId: folder.id, parentId: input.parentId, name: folder.name });

			return folder;
		}

		return transact(input.ownerId, createWithEvent);
	};
}
