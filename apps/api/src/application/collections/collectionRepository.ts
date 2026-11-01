import type { CollectionId, NodeId, UserId } from '@archeion/shared';

// A collection as its owner sees it, with how many of its items are outside the trash.
export type CollectionView = {
	readonly id: CollectionId;
	readonly name: string;
	readonly itemCount: number;
	readonly createdAt: Date;
	readonly updatedAt: Date;
};

export type RemovedCollection = {
	readonly endedAlbumLinks: number;
};

export interface CollectionRepository {
	// By name.
	list(ownerId: UserId): Promise<ReadonlyArray<CollectionView>>;
	// Null when it is not the owner's.
	find(ownerId: UserId, collectionId: CollectionId): Promise<CollectionView | null>;
	// Under the owner's lock, so two at once cannot pass the limit together; throws past it.
	create(ownerId: UserId, name: string, maxCollections: number): Promise<CollectionView>;
	rename(ownerId: UserId, collectionId: CollectionId, name: string): Promise<CollectionView | null>;
	// How many album links that still worked it ended, or null when there was no such collection of the owner.
	remove(ownerId: UserId, collectionId: CollectionId): Promise<RemovedCollection | null>;
	// Null when the collection, or the item (outside the trash), is not the owner's. Adding one
	// already there changes nothing; throws past the item limit.
	addItem(ownerId: UserId, collectionId: CollectionId, nodeId: NodeId, maxItems: number): Promise<CollectionView | null>;
	// Null when the collection is not the owner's; taking out one not there changes nothing.
	removeItem(ownerId: UserId, collectionId: CollectionId, nodeId: NodeId): Promise<CollectionView | null>;
}
