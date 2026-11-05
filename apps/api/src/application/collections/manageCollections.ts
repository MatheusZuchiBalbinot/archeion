import { MAX_COLLECTION_ITEMS, MAX_COLLECTIONS, type CollectionId, type NodeId, type UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { AuditLog } from '../auth/ports';
import type { CollectionDetails, CollectionRepository, CollectionView, ItemMove } from './collectionRepository';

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
	readonly create: (input: { readonly ownerId: UserId; readonly details: CollectionDetails }) => Promise<CollectionView>;
	readonly update: (input: CollectionTarget & { readonly details: CollectionDetails }) => Promise<CollectionView>;
	// Deletes the collection only: its items stay where they are. Its album links end with it.
	readonly remove: (input: RemoveCollectionInput) => Promise<void>;
	readonly addItem: (input: CollectionItemTarget) => Promise<CollectionView>;
	// A snapshot of a folder's files: what lands in the folder later stays out.
	readonly collectFolder: (input: { readonly ownerId: UserId; readonly folderId: NodeId }) => Promise<CollectionView>;
	readonly removeItem: (input: CollectionItemTarget) => Promise<CollectionView>;
	readonly moveItem: (input: CollectionItemTarget & { readonly move: ItemMove }) => Promise<CollectionView>;
	// An image of the collection, or null for none; anything else is a 404.
	readonly setCover: (input: CollectionTarget & { readonly nodeId: NodeId | null }) => Promise<CollectionView>;
};

/**
 * The owner's collections: list them, make one, edit one, delete one, put items in and take them
 * out, order them and pick a cover. Adding or taking out twice is a no-op. Anything of someone else
 * is a 404.
 */
export function buildManageCollections({ collections, auditLog }: ManageCollectionsDependencies): ManageCollections {
	async function update(input: CollectionTarget & { readonly details: CollectionDetails }): Promise<CollectionView> {
		return foundOrThrow(await collections.update(input.ownerId, input.collectionId, input.details));
	}

	async function moveItem(input: CollectionItemTarget & { readonly move: ItemMove }): Promise<CollectionView> {
		return foundOrThrow(await collections.moveItem(input.ownerId, input.collectionId, input.nodeId, input.move));
	}

	async function setCover(input: CollectionTarget & { readonly nodeId: NodeId | null }): Promise<CollectionView> {
		return foundOrThrow(await collections.setCover(input.ownerId, input.collectionId, input.nodeId));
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

	async function collectFolder(input: { readonly ownerId: UserId; readonly folderId: NodeId }): Promise<CollectionView> {
		const limits = { maxCollections: MAX_COLLECTIONS, maxItems: MAX_COLLECTION_ITEMS };
		const collection = await collections.createFromFolder(input.ownerId, input.folderId, limits);

		if (collection === null) {
			throw new NotFoundError('Folder not found');
		}

		return collection;
	}

	async function removeItem(input: CollectionItemTarget): Promise<CollectionView> {
		return foundOrThrow(await collections.removeItem(input.ownerId, input.collectionId, input.nodeId));
	}

	return {
		list: (ownerId) => collections.list(ownerId),
		create: (input) => collections.create(input.ownerId, input.details, MAX_COLLECTIONS),
		update,
		remove,
		addItem,
		collectFolder,
		removeItem,
		moveItem,
		setCover,
	};
}

function foundOrThrow(collection: CollectionView | null): CollectionView {
	if (collection === null) {
		throw new NotFoundError('Collection not found');
	}

	return collection;
}
