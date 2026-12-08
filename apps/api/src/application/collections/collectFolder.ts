import { MAX_COLLECTION_ITEMS, MAX_COLLECTIONS, type NodeId, type UserId } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import { NotFoundError } from '../../domain/errors';
import type { CollectionRepository, CollectionView } from './collectionRepository';
import { createdOrRefused } from './manageCollections';

export type CollectFolderInput = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
};

export type CollectFolder = (input: CollectFolderInput) => Promise<CollectionView>;

/**
 * A collection of a folder's files as they are now, named after it: what lands in the folder later
 * stays out. The root, which is the whole drive, is not a folder to collect.
 */
export function buildCollectFolder(collections: CollectionRepository): CollectFolder {
	return async function collectFolder(input: CollectFolderInput): Promise<CollectionView> {
		const limits = { maxCollections: MAX_COLLECTIONS, maxItems: MAX_COLLECTION_ITEMS };
		const created = await collections.createFromFolder(input.ownerId, input.folderId, limits);

		if (created.status === STATUS.targetNotFound) {
			throw new NotFoundError('Folder not found');
		}

		return createdOrRefused(created);
	};
}
