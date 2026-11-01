import { and, asc, count, eq, isNotNull, sql } from 'drizzle-orm';

import { collectionIdSchema, type CollectionId, type NodeId, type UserId } from '@archeion/shared';

import type { CollectionRepository, CollectionView, RemovedCollection } from '../../application/collections/collectionRepository';
import { CollectionFullError, CollectionLimitReachedError } from '../../domain/errors';
import type { Executor } from './accountUsage';
import type { Database } from './database';
import { isActiveAlbumLink } from './drizzleAlbumLinkRepository';
import { isVisible } from './drizzleNodeRepository';
import { albumLinks, collectionItems, collections, nodes, users } from './schema';

// The items outside the trash: the joins keep only those, and count() skips the rows without one.
const collectionColumns = {
	id: collections.id,
	name: collections.name,
	itemCount: sql<number>`count(${nodes.id})::int`,
	createdAt: collections.createdAt,
	updatedAt: collections.updatedAt,
};

type CollectionRow = {
	readonly id: string;
	readonly name: string;
	readonly itemCount: number;
	readonly createdAt: Date;
	readonly updatedAt: Date;
};

export function createCollectionRepository(database: Database): CollectionRepository {
	return { list, find, create, rename, remove, addItem, removeItem };

	async function list(ownerId: UserId): Promise<ReadonlyArray<CollectionView>> {
		const rows = await selectCollections(database)
			.where(eq(collections.ownerId, ownerId))
			.orderBy(asc(sql`lower(${collections.name})`), asc(collections.id));

		return rows.map(toCollectionView);
	}

	function find(ownerId: UserId, collectionId: CollectionId): Promise<CollectionView | null> {
		return findIn(database, ownerId, collectionId);
	}

	function create(ownerId: UserId, name: string, maxCollections: number): Promise<CollectionView> {
		return database.transaction(async (transaction) => {
			await transaction.select({ id: users.id }).from(users).where(eq(users.id, ownerId)).for('update');

			const [existing] = await transaction.select({ total: count() }).from(collections).where(eq(collections.ownerId, ownerId));

			if ((existing?.total ?? 0) >= maxCollections) {
				throw new CollectionLimitReachedError('There are as many collections as there may be');
			}

			const [inserted] = await transaction.insert(collections).values({ ownerId, name }).returning({ id: collections.id });
			const created = inserted === undefined ? null : await findIn(transaction, ownerId, collectionIdSchema.parse(inserted.id));

			if (created === null) {
				throw new Error('The collection was not created');
			}

			return created;
		});
	}

	async function rename(ownerId: UserId, collectionId: CollectionId, name: string): Promise<CollectionView | null> {
		const updated = await database
			.update(collections)
			.set({ name, updatedAt: sql`now()` })
			.where(and(eq(collections.id, collectionId), eq(collections.ownerId, ownerId)))
			.returning({ id: collections.id });

		return updated.length === 0 ? null : find(ownerId, collectionId);
	}

	// The links go with the collection (CASCADE); the ones that still worked are counted first, in the
	// same transaction, so their end can be told.
	function remove(ownerId: UserId, collectionId: CollectionId): Promise<RemovedCollection | null> {
		return database.transaction(async (transaction) => {
			const [ended] = await transaction
				.select({ total: count() })
				.from(albumLinks)
				.innerJoin(collections, eq(collections.id, albumLinks.collectionId))
				.where(and(eq(albumLinks.collectionId, collectionId), eq(collections.ownerId, ownerId), isActiveAlbumLink));
			const removed = await transaction
				.delete(collections)
				.where(and(eq(collections.id, collectionId), eq(collections.ownerId, ownerId)))
				.returning({ id: collections.id });

			return removed.length === 0 ? null : { endedAlbumLinks: ended?.total ?? 0 };
		});
	}

	// The collection's row is held while it is checked and filled, so two adds at once cannot pass
	// the item limit together.
	function addItem(ownerId: UserId, collectionId: CollectionId, nodeId: NodeId, maxItems: number): Promise<CollectionView | null> {
		return database.transaction(async (transaction) => {
			const isOwnCollection = and(eq(collections.id, collectionId), eq(collections.ownerId, ownerId));
			const [collection] = await transaction.select({ id: collections.id }).from(collections).where(isOwnCollection).for('update');
			// The root is not an item to collect: it is the whole drive.
			const isOwnVisibleItem = and(eq(nodes.id, nodeId), eq(nodes.ownerId, ownerId), isVisible, isNotNull(nodes.parentId));
			const [node] = await transaction.select({ id: nodes.id }).from(nodes).where(isOwnVisibleItem);
			const isMissing = collection === undefined || node === undefined;

			if (isMissing) {
				return null;
			}

			const [held] = await transaction.select({ total: count() }).from(collectionItems).where(eq(collectionItems.collectionId, collectionId));
			const isFull = (held?.total ?? 0) >= maxItems;

			if (isFull) {
				throw new CollectionFullError('The collection holds as many items as it may');
			}

			await transaction.insert(collectionItems).values({ collectionId, nodeId }).onConflictDoNothing();
			await touch(transaction, collectionId);

			return findIn(transaction, ownerId, collectionId);
		});
	}

	async function removeItem(ownerId: UserId, collectionId: CollectionId, nodeId: NodeId): Promise<CollectionView | null> {
		const collection = await find(ownerId, collectionId);

		if (collection === null) {
			return null;
		}

		await database.delete(collectionItems).where(and(eq(collectionItems.collectionId, collectionId), eq(collectionItems.nodeId, nodeId)));
		await touch(database, collectionId);

		return find(ownerId, collectionId);
	}
}

async function touch(executor: Executor, collectionId: CollectionId): Promise<void> {
	await executor
		.update(collections)
		.set({ updatedAt: sql`now()` })
		.where(eq(collections.id, collectionId));
}

async function findIn(executor: Executor, ownerId: UserId, collectionId: CollectionId): Promise<CollectionView | null> {
	const [row] = await selectCollections(executor).where(and(eq(collections.id, collectionId), eq(collections.ownerId, ownerId)));

	return row === undefined ? null : toCollectionView(row);
}

function selectCollections(executor: Executor) {
	return executor
		.select(collectionColumns)
		.from(collections)
		.leftJoin(collectionItems, eq(collectionItems.collectionId, collections.id))
		.leftJoin(nodes, and(eq(nodes.id, collectionItems.nodeId), isVisible))
		.groupBy(collections.id)
		.$dynamic();
}

function toCollectionView(row: CollectionRow): CollectionView {
	return { ...row, id: collectionIdSchema.parse(row.id) };
}
