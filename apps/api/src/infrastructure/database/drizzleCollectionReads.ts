import { and, asc, eq, inArray, sql } from 'drizzle-orm';

import type { CollectionId, NodeId, UserId } from '@archeion/shared';

import type {
	CollectionItemsQuery,
	CollectionReads,
	CollectionSortKey,
} from '../../application/collections/collectionReads';
import type { LocatedEntry } from '../../application/shared/located';
import { isVisible, ownedBy, reachableBy } from './access';
import type { Database } from './database';
import { locatedColumns, location, toLocatedEntry } from './locatedRows';
import { toNodeId } from './rowMapping';
import { collectionItems, collections, nodes } from './schema';

export function createCollectionReads(database: Database): CollectionReads {
	return { listCollectionItems, findContained };

	async function listCollectionItems(
		query: CollectionItemsQuery,
	): Promise<ReadonlyArray<LocatedEntry<CollectionSortKey>>> {
		const isInOwnCollection = and(
			eq(collectionItems.nodeId, nodes.id),
			eq(collectionItems.collectionId, query.collectionId),
		);
		const isAfterCursor =
			query.after === null
				? undefined
				: sql`(${collectionItems.position}, ${nodes.id}) > (${query.after.position}, ${query.after.id}::uuid)`;
		const rows = await database
			.select({ ...locatedColumns, position: collectionItems.position })
			.from(nodes)
			.innerJoin(location, eq(location.id, nodes.parentId))
			.innerJoin(collectionItems, isInOwnCollection)
			.where(and(reachableBy(query.ownerId), isVisible, isAfterCursor))
			.orderBy(asc(collectionItems.position), asc(nodes.id))
			.limit(query.limit);

		return rows.map((row) => toLocatedEntry(row, { position: row.position, id: toNodeId(row.id) }));
	}

	async function findContained(
		ownerId: UserId,
		collectionId: CollectionId,
		nodeIds: ReadonlyArray<NodeId>,
	): Promise<ReadonlySet<NodeId>> {
		if (nodeIds.length === 0) {
			return new Set();
		}

		const rows = await database
			.select({ nodeId: collectionItems.nodeId })
			.from(collectionItems)
			.innerJoin(collections, eq(collections.id, collectionItems.collectionId))
			.where(
				and(
					eq(collectionItems.collectionId, collectionId),
					ownedBy(ownerId, collections.ownerId),
					inArray(collectionItems.nodeId, [...nodeIds]),
				),
			);

		return new Set(rows.map((row) => toNodeId(row.nodeId)));
	}
}
