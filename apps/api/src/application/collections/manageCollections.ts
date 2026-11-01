import { MAX_COLLECTION_ITEMS, MAX_COLLECTIONS, type CollectionId, type NodeId, type UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { AuditLog } from '../auth/ports';
import type { CollectionRepository, CollectionView } from './collectionRepository';

export type CollectionTarget = {
	readonly ownerId: UserId;
	readonly collectionId: CollectionId;
};

export type RemoveCollectionInput = CollectionTarget & {
	readonly requestId: string;
};

export type CollectionItemTarget = CollectionTarget & {
	readonly nodeId: NodeId;
};

export type ManageCollectionsDependencies = {
	readonly collections: CollectionRepository;
	readonly auditLog: AuditLog;
};

export type ManageCollections = {
	readonly list: (ownerId: UserId) => Promise<ReadonlyArray<CollectionView>>;
	readonly create: (input: { readonly ownerId: UserId; readonly name: string }) => Promise<CollectionView>;
	readonly rename: (input: CollectionTarget & { readonly name: string }) => Promise<CollectionView>;
	// Deletes the collection only: its items stay where they are. Its album links end with it.
	readonly remove: (input: RemoveCollectionInput) => Promise<void>;
	readonly addItem: (input: CollectionItemTarget) => Promise<CollectionView>;
	readonly removeItem: (input: CollectionItemTarget) => Promise<CollectionView>;
};

/**
 * The owner's collections: list them, make one, rename one, delete one, and put items in and take
 * them out. Adding or taking out twice is a no-op. Anything of someone else is a 404.
 */
export function buildManageCollections({ collections, auditLog }: ManageCollectionsDependencies): ManageCollections {
	async function rename(input: CollectionTarget & { readonly name: string }): Promise<CollectionView> {
		return foundOrThrow(await collections.rename(input.ownerId, input.collectionId, input.name));
	}

	async function remove(input: RemoveCollectionInput): Promise<void> {
		const removed = await collections.remove(input.ownerId, input.collectionId);

		if (removed === null) {
			throw new NotFoundError('Collection not found');
		}

		// Ending a link is a security event wherever it happens, the same as revoking it by hand.
		for (let ended = 0; ended < removed.endedAlbumLinks; ended += 1) {
			await auditLog.record({ actorId: input.ownerId, action: 'album_link_revoked', requestId: input.requestId });
		}
	}

	async function addItem(input: CollectionItemTarget): Promise<CollectionView> {
		return foundOrThrow(await collections.addItem(input.ownerId, input.collectionId, input.nodeId, MAX_COLLECTION_ITEMS));
	}

	async function removeItem(input: CollectionItemTarget): Promise<CollectionView> {
		return foundOrThrow(await collections.removeItem(input.ownerId, input.collectionId, input.nodeId));
	}

	return {
		list: (ownerId) => collections.list(ownerId),
		create: (input) => collections.create(input.ownerId, input.name, MAX_COLLECTIONS),
		rename,
		remove,
		addItem,
		removeItem,
	};
}

function foundOrThrow(collection: CollectionView | null): CollectionView {
	if (collection === null) {
		throw new NotFoundError('Collection not found');
	}

	return collection;
}
