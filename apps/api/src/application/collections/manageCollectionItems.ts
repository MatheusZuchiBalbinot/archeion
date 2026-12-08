import { MAX_COLLECTION_ITEMS, type NodeId } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import { CollectionFullError, NotFoundError } from '../../domain/errors';
import type { CollectionAddition, CollectionRepository, CollectionView, ItemMove } from './collectionRepository';
import type { CollectionTarget } from './manageCollections';

export type CollectionItemTarget = CollectionTarget & {
	readonly nodeId: NodeId;
};

export type MoveCollectionItemInput = CollectionItemTarget & {
	readonly move: ItemMove;
};

export type SetCollectionCoverInput = CollectionTarget & {
	// An image of the collection, or null for none.
	readonly nodeId: NodeId | null;
};

export type ManageCollectionItems = {
	readonly addItem: (input: CollectionItemTarget) => Promise<CollectionView>;
	readonly removeItem: (input: CollectionItemTarget) => Promise<CollectionView>;
	readonly moveItem: (input: MoveCollectionItemInput) => Promise<CollectionView>;
	readonly setCover: (input: SetCollectionCoverInput) => Promise<CollectionView>;
};

/**
 * What a collection holds: put items in and take them out, order them and pick a cover. Adding or
 * taking out twice is a no-op. Anything of someone else is a 404.
 */
export function buildManageCollectionItems(collections: CollectionRepository): ManageCollectionItems {
	return {
		addItem: async (input) => addedOrThrow(await collections.addItem(input.ownerId, input.collectionId, input.nodeId, MAX_COLLECTION_ITEMS)),
		removeItem: async (input) => foundOrThrow(await collections.removeItem(input.ownerId, input.collectionId, input.nodeId)),
		moveItem: async (input) => foundOrThrow(await collections.moveItem(input.ownerId, input.collectionId, input.nodeId, input.move)),
		setCover: async (input) => foundOrThrow(await collections.setCover(input.ownerId, input.collectionId, input.nodeId)),
	};
}

function addedOrThrow(addition: CollectionAddition): CollectionView {
	if (addition.status === STATUS.notFound) {
		return foundOrThrow(null);
	}

	if (addition.status === STATUS.full) {
		throw new CollectionFullError('The collection holds as many items as it may');
	}

	return addition.collection;
}

function foundOrThrow(collection: CollectionView | null): CollectionView {
	if (collection === null) {
		// The collection, the item, or (for a cover) an image among its items: none tells which.
		throw new NotFoundError('Collection or item not found');
	}

	return collection;
}
