import { MAX_COLLECTION_ITEMS, MAX_COLLECTIONS } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import { NotFoundError } from '../../domain/errors';
import type { OwnedFolder } from '../shared/ownedTarget';
import type { CollectionRepository, CollectionView } from './collectionRepository';
import { createdOrRefused } from './manageCollections';

export type CollectFolder = (input: OwnedFolder) => Promise<CollectionView>;

/** As they are now: what lands in the folder later stays out. The root, the whole drive, is not a folder to collect. */
export function buildCollectFolder(collections: CollectionRepository): CollectFolder {
	return async function collectFolder(input: OwnedFolder): Promise<CollectionView> {
		const limits = { maxCollections: MAX_COLLECTIONS, maxItems: MAX_COLLECTION_ITEMS };
		const created = await collections.createFromFolder(input.ownerId, input.folderId, limits);

		if (created.status === STATUS.targetNotFound) {
			throw new NotFoundError('Folder not found');
		}

		return createdOrRefused(created);
	};
}
