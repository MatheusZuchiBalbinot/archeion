import { and, asc, eq } from 'drizzle-orm';

import type { AlbumCatalog, AlbumContents, AlbumContentsQuery } from '../../application/albums/albumCatalog';
import { visibleCoverOf } from '../../domain/albums/albumRules';
import { isVisible, reachableBy } from './access';
import type { Database } from './database';
import { nodeColumns } from './drizzleNodeRepository';
import { toNodeId, toStoredFile } from './rowMapping';
import { collectionItems, collections, nodes } from './schema';

export function createAlbumCatalog(database: Database): AlbumCatalog {
	return { contentsOf };

	// Files only, before the limit: folders kept among the first items would push files out.
	async function contentsOf(query: AlbumContentsQuery): Promise<AlbumContents | null> {
		const isOwnCollection = and(eq(collections.id, query.collectionId), eq(collections.ownerId, query.ownerId));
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
			.innerJoin(collectionItems, and(eq(collectionItems.nodeId, nodes.id), eq(collectionItems.collectionId, query.collectionId)))
			.where(and(reachableBy(query.ownerId), isVisible, eq(nodes.kind, 'file')))
			.orderBy(asc(collectionItems.position), asc(nodes.id))
			.limit(query.maxFiles);
		const files = rows.map(toStoredFile);
		const cover = collection.coverNodeId === null ? null : toNodeId(collection.coverNodeId);

		return { name: collection.name, description: collection.description, files, coverId: visibleCoverOf(cover, files) };
	}
}
