import type { CollectionId, NodeId, UserId } from '@archeion/shared';

// A collection as its owner sees it, with how many of its items are outside the trash.
export type CollectionView = {
	readonly id: CollectionId;
	readonly name: string;
	readonly description: string | null;
	readonly coverNodeId: NodeId | null;
	readonly itemCount: number;
	readonly createdAt: Date;
	readonly updatedAt: Date;
};

// What the person names and describes a collection with.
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

// What asking for a new collection comes to: the collection, or none past the owner's limit.
export type CollectionCreation = { readonly status: 'created'; readonly collection: CollectionView } | { readonly status: 'limitReached' };

// The same for one made from a folder, which may not be there.
export type FolderCollectionCreation = CollectionCreation | { readonly status: 'targetNotFound' };

// What adding an item comes to: the collection with it, or why it is not there.
export type CollectionAddition =
	{ readonly status: 'added'; readonly collection: CollectionView } | { readonly status: 'notFound' } | { readonly status: 'full' };

export interface CollectionRepository {
	// By name.
	list(ownerId: UserId): Promise<ReadonlyArray<CollectionView>>;
	// Null when it is not the owner's.
	find(ownerId: UserId, collectionId: CollectionId): Promise<CollectionView | null>;
	// Under the owner's lock, so two at once cannot pass the limit together; none past it.
	create(ownerId: UserId, details: CollectionDetails, maxCollections: number): Promise<CollectionCreation>;
	update(ownerId: UserId, collectionId: CollectionId, details: CollectionDetails): Promise<CollectionView | null>;
	// A collection named after the folder, holding the files right inside it (outside the trash) in
	// name order, up to `maxItems`, with the first image as its cover. Under the owner's lock, as
	// `create`; none when the folder is not the owner's, or is the root.
	createFromFolder(ownerId: UserId, folderId: NodeId, limits: CollectionLimits): Promise<FolderCollectionCreation>;
	// Inside the owner's transaction: how many album links that still worked it ended, or null when
	// there was no such collection of the owner.
	remove(ownerId: UserId, collectionId: CollectionId): Promise<RemovedCollection | null>;
	// Not found when the collection, or the item (outside the trash), is not the owner's. Adding one
	// already there changes nothing; past the item limit, the collection is full.
	addItem(ownerId: UserId, collectionId: CollectionId, nodeId: NodeId, maxItems: number): Promise<CollectionAddition>;
	// Null when the collection is not the owner's; taking out one not there changes nothing.
	removeItem(ownerId: UserId, collectionId: CollectionId, nodeId: NodeId): Promise<CollectionView | null>;
	// Swaps the item with its neighbor among those outside the trash, under the collection's lock;
	// the first one moving up, or the last down, stays. Null when the item is not in the owner's collection.
	moveItem(ownerId: UserId, collectionId: CollectionId, nodeId: NodeId, move: ItemMove): Promise<CollectionView | null>;
	// An image among its items as the cover, or none. Null when the collection is not the owner's, or
	// the item is not an image in it.
	setCover(ownerId: UserId, collectionId: CollectionId, nodeId: NodeId | null): Promise<CollectionView | null>;
}
