import { MAX_ITEMS_PER_USER, type NodeId, type NodeName, type UserId } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import { ItemLimitReachedError, NotFoundError } from '../../domain/errors';
import type { Folder } from '../../domain/nodes/node';
import { assertUnreachable } from '../../lib/assertUnreachable';
import type { FolderCreation, NodeChange } from '../nodes/nodeRepository';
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
			const creation = await nodes.createFolder({ ...input, itemLimit: MAX_ITEMS_PER_USER });
			const folder = createdOrRefused(creation);

			await events.publish({
				type: 'folder_created',
				ownerId: input.ownerId,
				folderId: folder.id,
				parentId: input.parentId,
				name: folder.name,
			});

			return folder;
		}

		return transact(input.ownerId, createWithEvent);
	};
}

// Thrown inside the transaction, a refusal gives back the slot it may have taken.
function createdOrRefused(creation: FolderCreation): Folder {
	switch (creation.status) {
		case STATUS.created:
			return creation.folder;
		case STATUS.targetNotFound:
			throw new NotFoundError('Parent folder not found');
		case STATUS.limitReached:
			throw new ItemLimitReachedError('The owner is at the item limit');
		default:
			return assertUnreachable(creation);
	}
}
