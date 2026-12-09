import type { CollectionId, NodeId, UserId } from '@archeion/shared';

// With how many of its items are outside the trash.
export type CollectionView = {
	readonly id: CollectionId;
	readonly name: string;
	readonly description: string | null;
	readonly coverNodeId: NodeId | null;
	readonly itemCount: number;
	readonly createdAt: Date;
	readonly updatedAt: Date;
};

export type CollectionDetails = {
	readonly name: string;
	readonly description: string | null;
};

export type ItemMove = 'up' | 'down';

export type RemovedCollection = {
	readonly endedAlbumLinks: number;
};

export type CollectionLimits = {
	readonly maxCollections: number;
	readonly maxItems: number;
};

export type CollectionCreation =
	{ readonly status: 'created'; readonly collection: CollectionView } | { readonly status: 'limitReached' };

// For one made from a folder, which may not be there.
export type FolderCollectionCreation = CollectionCreation | { readonly status: 'targetNotFound' };

export type CollectionAddition =
	| { readonly status: 'added'; readonly collection: CollectionView }
	| { readonly status: 'notFound' }
	| { readonly status: 'full' };

export interface CollectionRepository {
	// By name.
	list(ownerId: UserId): Promise<ReadonlyArray<CollectionView>>;
	// Null when it is not the owner's.
	find(ownerId: UserId, collectionId: CollectionId): Promise<CollectionView | null>;
	// Under the owner's lock, so two at once cannot pass the limit together.
	create(ownerId: UserId, details: CollectionDetails, maxCollections: number): Promise<CollectionCreation>;
	update(ownerId: UserId, collectionId: CollectionId, details: CollectionDetails): Promise<CollectionView | null>;
	// Named after the folder, with the files right inside it (outside the trash) in name order, up to `maxItems`, the
	// first image as its cover. Under the owner's lock; none when the folder is not the owner's, or is the root.
	createFromFolder(ownerId: UserId, folderId: NodeId, limits: CollectionLimits): Promise<FolderCollectionCreation>;
	// Inside the owner's transaction: how many working album links it ended; null when there was no such collection of
	// the owner.
	remove(ownerId: UserId, collectionId: CollectionId): Promise<RemovedCollection | null>;
	// Not found when the collection, or the item (outside the trash), is not the owner's. Adding one already there
	// changes nothing.
	addItem(ownerId: UserId, collectionId: CollectionId, nodeId: NodeId, maxItems: number): Promise<CollectionAddition>;
	// Null when the collection is not the owner's; taking out one not there changes nothing.
	removeItem(ownerId: UserId, collectionId: CollectionId, nodeId: NodeId): Promise<CollectionView | null>;
	// Among the items outside the trash, under the collection's lock; at either end the item stays. Null when it is not
	// in the owner's collection.
	moveItem(ownerId: UserId, collectionId: CollectionId, nodeId: NodeId, move: ItemMove): Promise<CollectionView | null>;
	// Null when the collection is not the owner's, or the item is not an image in it.
	setCover(ownerId: UserId, collectionId: CollectionId, nodeId: NodeId | null): Promise<CollectionView | null>;
}
