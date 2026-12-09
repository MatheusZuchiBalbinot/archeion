import type { CollectionId, NodeId, UserId } from '@archeion/shared';

import type { LocatedEntry, ViewQuery } from '../shared/located';

// The person's own order, then the id.
export type CollectionSortKey = {
	readonly position: number;
	readonly id: NodeId;
};

export type CollectionItemsQuery = ViewQuery<CollectionSortKey> & {
	readonly collectionId: CollectionId;
};

export interface CollectionReads {
	// In the person's own order.
	listCollectionItems(query: CollectionItemsQuery): Promise<ReadonlyArray<LocatedEntry<CollectionSortKey>>>;
	// Which of these items the owner's collection already holds.
	findContained(
		ownerId: UserId,
		collectionId: CollectionId,
		nodeIds: ReadonlyArray<NodeId>,
	): Promise<ReadonlySet<NodeId>>;
}
