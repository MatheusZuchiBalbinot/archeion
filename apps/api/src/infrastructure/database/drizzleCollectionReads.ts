import { and, asc, eq, sql } from 'drizzle-orm';

import type { CollectionItemsQuery, CollectionReads, CollectionSortKey } from '../../application/collections/collectionReads';
import type { LocatedEntry } from '../../application/shared/located';
import { isVisible, reachableBy } from './access';
import type { Database } from './database';
import { locatedColumns, location, toLocatedEntry } from './locatedRows';
import { toNodeId } from './rowMapping';
import { collectionItems, nodes } from './schema';

export function createCollectionReads(database: Database): CollectionReads {
	return { listCollectionItems };

	async function listCollectionItems(query: CollectionItemsQuery): Promise<ReadonlyArray<LocatedEntry<CollectionSortKey>>> {
		const isInOwnCollection = and(eq(collectionItems.nodeId, nodes.id), eq(collectionItems.collectionId, query.collectionId));
		const isAfterCursor =
			query.after === null ? undefined : sql`(${collectionItems.position}, ${nodes.id}) > (${query.after.position}, ${query.after.id}::uuid)`;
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
}
