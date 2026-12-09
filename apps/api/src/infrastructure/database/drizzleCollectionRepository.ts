import { and, asc, count, desc, eq, gt, isNotNull, like, lt, max, sql } from 'drizzle-orm';

import {
	collectionIdSchema,
	IMAGE_TYPE_PREFIX,
	ITEM_MOVE,
	NODE_KIND,
	type CollectionId,
	type NodeId,
	type UserId,
} from '@archeion/shared';

import type {
	CollectionAddition,
	CollectionCreation,
	CollectionDetails,
	CollectionLimits,
	CollectionRepository,
	CollectionView,
	FolderCollectionCreation,
	ItemMove,
	RemovedCollection,
} from '../../application/collections/collectionRepository';
import { STATUS } from '../../constants/archeion';
import { isVisible, ownedBy, reachableBy } from './access';
import { lockOwner } from './accountUsage';
import type { Database, Executor } from './database';
import { isActiveAlbumLink } from './drizzleAlbumLinkRepository';
import { firstRow, toNodeId } from './rowMapping';
import { albumLinks, collectionItems, collections, nodes } from './schema';

// The items outside the trash: the joins keep only those, and count() skips the rows without one.
const collectionColumns = {
	id: collections.id,
	name: collections.name,
	description: collections.description,
	coverNodeId: collections.coverNodeId,
	itemCount: sql<number>`count(${nodes.id})::int`,
	createdAt: collections.createdAt,
	updatedAt: collections.updatedAt,
};

type CollectionRow = {
	readonly id: string;
	readonly name: string;
	readonly description: string | null;
	readonly coverNodeId: string | null;
	readonly itemCount: number;
	readonly createdAt: Date;
	readonly updatedAt: Date;
};

export function createCollectionRepository(database: Database): CollectionRepository {
	return { list, find, create, createFromFolder, update, remove, addItem, removeItem, moveItem, setCover };

	async function list(ownerId: UserId): Promise<ReadonlyArray<CollectionView>> {
		const rows = await selectCollections(database)
			.where(ownedBy(ownerId, collections.ownerId))
			.orderBy(asc(sql`lower(${collections.name})`), asc(collections.id));

		return rows.map(toCollectionView);
	}

	function find(ownerId: UserId, collectionId: CollectionId): Promise<CollectionView | null> {
		return findIn(database, ownerId, collectionId);
	}

	function create(ownerId: UserId, details: CollectionDetails, maxCollections: number): Promise<CollectionCreation> {
		return database.transaction(async (transaction) => {
			await lockOwner(transaction, ownerId);

			const existing = firstRow(
				await transaction.select({ total: count() }).from(collections).where(ownedBy(ownerId, collections.ownerId)),
				'Counting the collections',
			);

			if (existing.total >= maxCollections) {
				return { status: STATUS.limitReached };
			}

			const [inserted] = await transaction
				.insert(collections)
				.values({ ownerId, ...details })
				.returning({ id: collections.id });
			const created =
				inserted === undefined ? null : await findIn(transaction, ownerId, collectionIdSchema.parse(inserted.id));

			if (created === null) {
				throw new Error('The collection was not created');
			}

			return { status: STATUS.created, collection: created };
		});
	}

	function createFromFolder(
		ownerId: UserId,
		folderId: NodeId,
		limits: CollectionLimits,
	): Promise<FolderCollectionCreation> {
		return database.transaction(async (transaction) => {
			await lockOwner(transaction, ownerId);

			const isOwnFolder = and(
				eq(nodes.id, folderId),
				reachableBy(ownerId),
				isVisible,
				eq(nodes.kind, NODE_KIND.folder),
				isNotNull(nodes.parentId),
			);
			const [folder] = await transaction.select({ name: nodes.name }).from(nodes).where(isOwnFolder);

			if (folder === undefined) {
				return { status: STATUS.targetNotFound };
			}

			const existing = firstRow(
				await transaction.select({ total: count() }).from(collections).where(ownedBy(ownerId, collections.ownerId)),
				'Counting the collections',
			);

			if (existing.total >= limits.maxCollections) {
				return { status: STATUS.limitReached };
			}

			const files = await transaction
				.select({ id: nodes.id, contentType: nodes.contentType })
				.from(nodes)
				.where(and(eq(nodes.parentId, folderId), reachableBy(ownerId), isVisible, eq(nodes.kind, NODE_KIND.file)))
				.orderBy(asc(nodes.nameKey), asc(nodes.id))
				.limit(limits.maxItems);
			const cover = files.find((file) => file.contentType?.startsWith(IMAGE_TYPE_PREFIX) === true) ?? null;
			const [inserted] = await transaction
				.insert(collections)
				.values({ ownerId, name: folder.name, description: null, coverNodeId: cover?.id ?? null })
				.returning({ id: collections.id });

			if (inserted === undefined) {
				throw new Error('The collection was not created');
			}

			const collectionId = collectionIdSchema.parse(inserted.id);

			if (files.length > 0) {
				await transaction
					.insert(collectionItems)
					.values(files.map((file, index) => ({ collectionId, nodeId: file.id, position: index + 1 })));
			}

			return { status: STATUS.created, collection: await foundIn(transaction, ownerId, collectionId) };
		});
	}

	async function update(
		ownerId: UserId,
		collectionId: CollectionId,
		details: CollectionDetails,
	): Promise<CollectionView | null> {
		const updated = await database
			.update(collections)
			.set({ ...details, updatedAt: sql`now()` })
			.where(and(eq(collections.id, collectionId), ownedBy(ownerId, collections.ownerId)))
			.returning({ id: collections.id });

		return updated.length === 0 ? null : find(ownerId, collectionId);
	}

	// The links go with the collection (CASCADE); the ones that still worked are counted first, in the
	// same transaction, so their end can be told.
	async function remove(ownerId: UserId, collectionId: CollectionId): Promise<RemovedCollection | null> {
		const ended = firstRow(
			await database
				.select({ total: count() })
				.from(albumLinks)
				.innerJoin(collections, eq(collections.id, albumLinks.collectionId))
				.where(
					and(eq(albumLinks.collectionId, collectionId), ownedBy(ownerId, collections.ownerId), isActiveAlbumLink),
				),
			'Counting the ended album links',
		);
		const removed = await database
			.delete(collections)
			.where(and(eq(collections.id, collectionId), ownedBy(ownerId, collections.ownerId)))
			.returning({ id: collections.id });

		return removed.length === 0 ? null : { endedAlbumLinks: ended.total };
	}

	// The collection's row is held while it is checked and filled, so two adds at once cannot pass
	// the item limit together.
	function addItem(
		ownerId: UserId,
		collectionId: CollectionId,
		nodeId: NodeId,
		maxItems: number,
	): Promise<CollectionAddition> {
		return database.transaction(async (transaction) => {
			const isOwnCollection = and(eq(collections.id, collectionId), ownedBy(ownerId, collections.ownerId));
			const [collection] = await transaction
				.select({ id: collections.id })
				.from(collections)
				.where(isOwnCollection)
				.for('update');
			// The root is not an item to collect: it is the whole drive.
			const isOwnVisibleItem = and(eq(nodes.id, nodeId), reachableBy(ownerId), isVisible, isNotNull(nodes.parentId));
			const [node] = await transaction.select({ id: nodes.id }).from(nodes).where(isOwnVisibleItem);
			const isMissing = collection === undefined || node === undefined;

			if (isMissing) {
				return { status: STATUS.notFound };
			}

			// Adding again what is already there is a no-op, even in a full collection.
			const isItem = and(eq(collectionItems.collectionId, collectionId), eq(collectionItems.nodeId, nodeId));
			const [present] = await transaction
				.select({ nodeId: collectionItems.nodeId })
				.from(collectionItems)
				.where(isItem);

			if (present !== undefined) {
				return { status: STATUS.added, collection: await foundIn(transaction, ownerId, collectionId) };
			}

			// Counted as the collection shows them: an item in the trash leaves its place free, and
			// restoring it may take the collection past the limit.
			const held = firstRow(
				await transaction
					.select({ total: count() })
					.from(collectionItems)
					.innerJoin(nodes, and(eq(nodes.id, collectionItems.nodeId), isVisible))
					.where(eq(collectionItems.collectionId, collectionId)),
				'Counting the collection items',
			);
			const isFull = held.total >= maxItems;

			if (isFull) {
				return { status: STATUS.full };
			}

			// Last in the person's order; the row lock above keeps two adds from taking the same place.
			const last = firstRow(
				await transaction
					.select({ position: max(collectionItems.position) })
					.from(collectionItems)
					.where(eq(collectionItems.collectionId, collectionId)),
				'Reading the last position',
			);
			const position = (last.position ?? 0) + 1;

			await transaction.insert(collectionItems).values({ collectionId, nodeId, position }).onConflictDoNothing();
			await touch(transaction, collectionId);

			return { status: STATUS.added, collection: await foundIn(transaction, ownerId, collectionId) };
		});
	}

	async function removeItem(
		ownerId: UserId,
		collectionId: CollectionId,
		nodeId: NodeId,
	): Promise<CollectionView | null> {
		const collection = await find(ownerId, collectionId);

		if (collection === null) {
			return null;
		}

		await database
			.delete(collectionItems)
			.where(and(eq(collectionItems.collectionId, collectionId), eq(collectionItems.nodeId, nodeId)));
		await touch(database, collectionId);

		return find(ownerId, collectionId);
	}

	function moveItem(
		ownerId: UserId,
		collectionId: CollectionId,
		nodeId: NodeId,
		move: ItemMove,
	): Promise<CollectionView | null> {
		return database.transaction(async (transaction) => {
			const isOwnCollection = and(eq(collections.id, collectionId), ownedBy(ownerId, collections.ownerId));
			const [collection] = await transaction
				.select({ id: collections.id })
				.from(collections)
				.where(isOwnCollection)
				.for('update');
			const [item] = await transaction
				.select({ position: collectionItems.position })
				.from(collectionItems)
				.where(and(eq(collectionItems.collectionId, collectionId), eq(collectionItems.nodeId, nodeId)));

			const isMissing = collection === undefined || item === undefined;

			if (isMissing) {
				return null;
			}

			const isUp = move === ITEM_MOVE.up;
			const isBeyond = isUp ? lt(collectionItems.position, item.position) : gt(collectionItems.position, item.position);
			const [neighbor] = await transaction
				.select({ nodeId: collectionItems.nodeId, position: collectionItems.position })
				.from(collectionItems)
				.innerJoin(nodes, and(eq(nodes.id, collectionItems.nodeId), isVisible))
				.where(and(eq(collectionItems.collectionId, collectionId), isBeyond))
				.orderBy(isUp ? desc(collectionItems.position) : asc(collectionItems.position))
				.limit(1);

			if (neighbor !== undefined) {
				await placeItem(transaction, collectionId, toNodeId(neighbor.nodeId), item.position);
				await placeItem(transaction, collectionId, nodeId, neighbor.position);
				await touch(transaction, collectionId);
			}

			return findIn(transaction, ownerId, collectionId);
		});
	}

	async function setCover(
		ownerId: UserId,
		collectionId: CollectionId,
		nodeId: NodeId | null,
	): Promise<CollectionView | null> {
		const collection = await find(ownerId, collectionId);

		if (collection === null) {
			return null;
		}

		const isClearingCover = nodeId === null;

		if (!isClearingCover && !(await isImageItem(collectionId, nodeId))) {
			return null;
		}

		await database
			.update(collections)
			.set({ coverNodeId: nodeId, updatedAt: sql`now()` })
			.where(eq(collections.id, collectionId));

		return find(ownerId, collectionId);
	}

	async function isImageItem(collectionId: CollectionId, nodeId: NodeId): Promise<boolean> {
		const [row] = await database
			.select({ id: nodes.id })
			.from(collectionItems)
			.innerJoin(nodes, and(eq(nodes.id, collectionItems.nodeId), isVisible))
			.where(
				and(
					eq(collectionItems.collectionId, collectionId),
					eq(collectionItems.nodeId, nodeId),
					like(nodes.contentType, `${IMAGE_TYPE_PREFIX}%`),
				),
			);

		return row !== undefined;
	}
}

async function placeItem(
	executor: Executor,
	collectionId: CollectionId,
	nodeId: NodeId,
	position: number,
): Promise<void> {
	await executor
		.update(collectionItems)
		.set({ position })
		.where(and(eq(collectionItems.collectionId, collectionId), eq(collectionItems.nodeId, nodeId)));
}

async function touch(executor: Executor, collectionId: CollectionId): Promise<void> {
	await executor
		.update(collections)
		.set({ updatedAt: sql`now()` })
		.where(eq(collections.id, collectionId));
}

// Read inside the transaction that made or changed it, which holds its row: the collection is there.
async function foundIn(executor: Executor, ownerId: UserId, collectionId: CollectionId): Promise<CollectionView> {
	const collection = await findIn(executor, ownerId, collectionId);

	if (collection === null) {
		throw new Error(`Collection ${collectionId} is gone inside its own transaction`);
	}

	return collection;
}

async function findIn(executor: Executor, ownerId: UserId, collectionId: CollectionId): Promise<CollectionView | null> {
	const [row] = await selectCollections(executor).where(
		and(eq(collections.id, collectionId), ownedBy(ownerId, collections.ownerId)),
	);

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
	return {
		...row,
		id: collectionIdSchema.parse(row.id),
		coverNodeId: row.coverNodeId === null ? null : toNodeId(row.coverNodeId),
	};
}
