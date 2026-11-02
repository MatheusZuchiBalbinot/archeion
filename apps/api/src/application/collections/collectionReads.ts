import type { CollectionId, NodeId } from '@archeion/shared';

import type { LocatedEntry, ViewQuery } from '../shared/located';

// Where an item sits in a collection: the person's own order, then the id.
export type CollectionSortKey = {
	readonly position: number;
	readonly id: NodeId;
};

export type CollectionItemsQuery = ViewQuery<CollectionSortKey> & {
	readonly collectionId: CollectionId;
};

export interface CollectionReads {
	// The items of one of the owner's collections, in the person's own order.
	listCollectionItems(query: CollectionItemsQuery): Promise<ReadonlyArray<LocatedEntry<CollectionSortKey>>>;
}
