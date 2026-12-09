import { and, asc, eq } from 'drizzle-orm';

import { NODE_KIND } from '@archeion/shared';

import type { AlbumCatalog, AlbumContents, AlbumContentsQuery } from '../../application/albums/albumCatalog';
import { visibleCoverOf } from '../../domain/albums/albumRules';
import { isVisible, ownedBy, reachableBy } from './access';
import type { Database } from './database';
import { nodeColumns } from './nodeRows';
import { toNodeId, toStoredFile } from './rowMapping';
import { collectionItems, collections, nodes } from './schema';

export function createAlbumCatalog(database: Database): AlbumCatalog {
	return { contentsOf };

	// Files only, before the limit: folders kept among the first items would push files out.
	async function contentsOf(query: AlbumContentsQuery): Promise<AlbumContents | null> {
		const isOwnCollection = and(eq(collections.id, query.collectionId), ownedBy(query.ownerId, collections.ownerId));
		const [collection] = await database
			.select({ name: collections.name, description: collections.description, coverNodeId: collections.coverNodeId })
			.from(collections)
			.where(isOwnCollection);

		if (collection === undefined) {
			return null;
		}

		const rows = await database
			.select(nodeColumns)
			.from(nodes)
			.innerJoin(
				collectionItems,
				and(eq(collectionItems.nodeId, nodes.id), eq(collectionItems.collectionId, query.collectionId)),
			)
			.where(and(reachableBy(query.ownerId), isVisible, eq(nodes.kind, NODE_KIND.file)))
			.orderBy(asc(collectionItems.position), asc(nodes.id))
			.limit(query.maxFiles);
		const files = rows.map(toStoredFile);
		const cover = collection.coverNodeId === null ? null : toNodeId(collection.coverNodeId);

		return { name: collection.name, description: collection.description, files, coverId: visibleCoverOf(cover, files) };
	}
}
