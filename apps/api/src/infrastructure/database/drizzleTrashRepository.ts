import { randomUUID } from 'node:crypto';
import { and, asc, count, desc, eq, inArray, isNull, lt, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';

import { TRASH_SORT, trashBatchIdSchema, type NodeId, type TrashBatchId, type TrashSort, type UserId } from '@archeion/shared';

import type { ItemTypeCounts } from '../../application/shared/itemTypeCounts';
import type { NodeLocation } from '../../application/shared/located';
import type {
	EmptiedTrash,
	ListedTrashBatch,
	ListTrashQuery,
	RestoreTarget,
	TrashBatch,
	TrashCursor,
	TrashedSubtree,
	TrashRepository,
	TrashTransaction,
} from '../../application/trash/trashRepository';
import { TRASH_SCOPE } from '../../constants/archeion';
import type { DriveNode, Folder } from '../../domain/nodes/node';
import { inTrash, notTrashed, notTrashedIn, ownedBy, ownedIn, reachableIn, trashedIn } from './access';
import { lockOwner } from './accountUsage';
import type { Database, Executor } from './database';
import { dropVersionsOf } from './fileVersionRows';
import { firstCounts, itemTypeCountColumns } from './itemTypeCounts';
import { instantText } from './locatedRows';
import { findNameHolder } from './nameHolders';
import { itemTypeIs, nameContains } from './nodeFilters';
import { findOwnedFolder, findOwnedNode, nodeColumns, translateNameConflict } from './nodeRows';
import { queuePublishedObjects } from './objectDeletionRows';
import { toDriveNode, toFolder, toNodeId, toUserId, type NodeRow } from './rowMapping';
import { nodes, shareLinks, trashBatches, users } from './schema';

// Everything in the owner's trash, or only some batches of it.
type TrashScope = { readonly kind: 'all' } | { readonly kind: 'batches'; readonly batchIds: ReadonlyArray<TrashBatchId> };

// The folder a trashed item was in.
const origin = alias(nodes, 'origin');
const batchColumns = { batchId: trashBatches.id, trashedAt: trashBatches.trashedAt, ...nodeColumns };
// The ready files trashed with the batch, its root included; read through the batch index.
const batchBytes =
	sql<number>`(select coalesce(sum(held.size_bytes), 0) from nodes held where held.deleted_batch_id = ${trashBatches.id} and held.status = 'ready')`.mapWith(
		Number,
	);
const SORT_TEXT_WIDTH = 20;

// The sorted value as text that sorts as the value does: when trashed (at the database's precision),
// or the bytes zero-padded.
function trashSortValue(sort: TrashSort): SQL<string> {
	if (sort === TRASH_SORT.largest) {
		return sql<string>`lpad((${batchBytes})::text, ${SORT_TEXT_WIDTH}, '0')`;
	}

	return sql<string>`${instantText(trashBatches.trashedAt)}`;
}

function cursorCondition(sortValue: SQL<string>, after: TrashCursor | null, isAscending: boolean): SQL | undefined {
	if (after === null) {
		return undefined;
	}

	return isAscending
		? sql`(${sortValue}, ${trashBatches.id}) > (${after.value}, ${after.id}::uuid)`
		: sql`(${sortValue}, ${trashBatches.id}) < (${after.value}, ${after.id}::uuid)`;
}

const countRowSchema = z.object({ removed: z.coerce.number() });
const batchRowSchema = z.object({ id: trashBatchIdSchema });
const endedLinksRowSchema = z.object({ ended: z.coerce.number() });

export function createTrashRepository(database: Database): TrashRepository {
	return { runExclusive, listBatches, countBatchTypes, listOwnersWithBatchesBefore };

	function runExclusive<T>(ownerId: UserId, work: (transaction: TrashTransaction) => Promise<T>): Promise<T> {
		return database.transaction(async (transaction) => {
			// The owner's row is the lock shared with moves and with every creation.
			await lockOwner(transaction, ownerId);

			return work(bindTransaction(transaction, ownerId));
		});
	}

	async function listOwnersWithBatchesBefore(cutoff: Date): Promise<ReadonlyArray<UserId>> {
		const rows = await database.selectDistinct({ ownerId: trashBatches.ownerId }).from(trashBatches).where(lt(trashBatches.trashedAt, cutoff));

		return rows.map((row) => toUserId(row.ownerId));
	}

	async function listBatches(query: ListTrashQuery): Promise<ReadonlyArray<ListedTrashBatch>> {
		const sortValue = trashSortValue(query.sort);
		const isAscending = query.sort === TRASH_SORT.expiring;
		const isPastCursor = cursorCondition(sortValue, query.after, isAscending);
		const isOfType = query.type === null ? undefined : itemTypeIs(query.type);
		const inOrder = isAscending ? asc : desc;
		const rows = await database
			.select({
				...batchColumns,
				sizeBytes: batchBytes,
				sortValue,
				originId: origin.id,
				originName: origin.name,
				originParentId: origin.parentId,
			})
			.from(trashBatches)
			.innerJoin(nodes, eq(nodes.id, trashBatches.rootNodeId))
			.leftJoin(origin, and(eq(origin.id, nodes.parentId), notTrashed(origin.deletedAt)))
			.where(and(isOwnedAndNamed(query.ownerId, query.text), isOfType, isPastCursor))
			.orderBy(inOrder(sortValue), inOrder(trashBatches.id))
			.limit(query.limit);

		return rows.map((row) => ({ ...toTrashBatch(row), origin: originOf(row), sizeBytes: row.sizeBytes, sortValue: row.sortValue }));
	}

	async function countBatchTypes(ownerId: UserId, text: string | null): Promise<ItemTypeCounts> {
		const rows = await database
			.select(itemTypeCountColumns())
			.from(trashBatches)
			.innerJoin(nodes, eq(nodes.id, trashBatches.rootNodeId))
			.where(isOwnedAndNamed(ownerId, text));

		return firstCounts(rows);
	}
}

// The owner's batches whose trashed item holds the text in its name, the listing's and the counts' alike.
function isOwnedAndNamed(ownerId: UserId, text: string | null): SQL | undefined {
	return and(ownedBy(ownerId, trashBatches.ownerId), text === null ? undefined : nameContains(text));
}

async function trashSubtree(executor: Executor, ownerId: UserId, nodeId: NodeId): Promise<TrashedSubtree> {
	const batchId = trashBatchIdSchema.parse(randomUUID());

	// The whole subtree shares the batch, pending uploads included, so it comes back, or goes, together.
	await executor.execute(sql`
		with recursive subtree as (
			select id from nodes where id = ${nodeId} and ${reachableIn('nodes', ownerId)} and ${notTrashedIn('nodes')}
			union all
			select child.id from nodes child join subtree on child.parent_id = subtree.id where ${notTrashedIn('child')}
		)
		update nodes set deleted_at = now(), deleted_batch_id = ${batchId} where id in (select id from subtree)
	`);
	await executor.insert(trashBatches).values({ id: batchId, ownerId, rootNodeId: nodeId });
	// Trashing cuts access: the links stop working now, and a restore does not bring them back.
	const endedShareLinks = await executor.execute(sql`
		update share_links set revoked_at = now()
		where revoked_at is null and node_id in (select id from nodes where deleted_batch_id = ${batchId})
	`);
	const endedUploadLinks = await executor.execute(sql`
		update upload_links set revoked_at = now()
		where revoked_at is null and folder_id in (select id from nodes where deleted_batch_id = ${batchId})
	`);
	const endedFolderLinks = await executor.execute(sql`
		update folder_links set revoked_at = now()
		where revoked_at is null and folder_id in (select id from nodes where deleted_batch_id = ${batchId})
	`);
	const endedLinks = {
		shareLinks: endedShareLinks.rowCount ?? 0,
		uploadLinks: endedUploadLinks.rowCount ?? 0,
		folderLinks: endedFolderLinks.rowCount ?? 0,
	};

	return { batchId, endedLinks };
}

function bindTransaction(executor: Executor, ownerId: UserId): TrashTransaction {
	return {
		findOwnedNode: (nodeId) => findOwnedNode(executor, ownerId, nodeId),
		findVisibleFolder: (folderId) => findOwnedFolder(executor, ownerId, folderId),
		findRootFolder: () => findRootFolder(executor, ownerId),
		findBatch: (batchId) => findBatch(executor, ownerId, batchId),
		findNameHolder: (parentId, name) => findNameHolder(executor, { ownerId, parentId }, name),
		trash: (nodeId) => trashSubtree(executor, ownerId, nodeId),
		countLinksEndedBy: (batchId) => countLinksEndedBy(executor, ownerId, batchId),
		restore: (target) => restoreBatch(executor, ownerId, target),
		emptyAll: () => emptyAll(executor, ownerId),
		emptyBefore: (cutoff) => emptyBefore(executor, ownerId, cutoff),
		emptyBatches: (batchIds) => emptyBatches(executor, ownerId, batchIds),
	};
}

async function findRootFolder(executor: Executor, ownerId: UserId): Promise<Folder> {
	const [row] = await executor
		.select(nodeColumns)
		.from(nodes)
		.where(and(ownedBy(ownerId), isNull(nodes.parentId)));

	if (row === undefined) {
		throw new Error('The owner has no root folder');
	}

	return toFolder(row);
}

async function findBatch(executor: Executor, ownerId: UserId, batchId: TrashBatchId): Promise<TrashBatch | null> {
	const [row] = await executor
		.select(batchColumns)
		.from(trashBatches)
		.innerJoin(nodes, eq(nodes.id, trashBatches.rootNodeId))
		.where(and(eq(trashBatches.id, batchId), ownedBy(ownerId, trashBatches.ownerId)));

	return row === undefined ? null : toTrashBatch(row);
}

// The trash ends the links at the batch's own instant, `now()` of its transaction: a link revoked at
// that very instant went with the batch, one revoked by hand before did not.
async function countLinksEndedBy(executor: Executor, ownerId: UserId, batchId: TrashBatchId): Promise<number> {
	const result = await executor.execute(sql`
		select
			(select count(*) from share_links link join nodes node on node.id = link.node_id
				where node.deleted_batch_id = batch.id and ${ownedIn('node', ownerId)} and link.revoked_at = batch.trashed_at)
			+ (select count(*) from upload_links link join nodes node on node.id = link.folder_id
				where node.deleted_batch_id = batch.id and ${ownedIn('node', ownerId)} and link.revoked_at = batch.trashed_at)
			+ (select count(*) from folder_links link join nodes node on node.id = link.folder_id
				where node.deleted_batch_id = batch.id and ${ownedIn('node', ownerId)} and link.revoked_at = batch.trashed_at) as ended
		from trash_batches batch
		where batch.id = ${batchId} and ${ownedIn('batch', ownerId)}
	`);
	const [row] = result.rows;

	return row === undefined ? 0 : endedLinksRowSchema.parse(row).ended;
}

async function restoreBatch(executor: Executor, ownerId: UserId, target: RestoreTarget): Promise<DriveNode> {
	const [batch] = await executor
		.delete(trashBatches)
		.where(and(eq(trashBatches.id, target.batchId), ownedBy(ownerId, trashBatches.ownerId)))
		.returning({ rootNodeId: trashBatches.rootNodeId });

	if (batch === undefined) {
		throw new Error(`Trash batch ${target.batchId} is gone`);
	}

	try {
		// Placed first, while still trashed and so outside the unique index; then the batch comes back.
		await executor
			.update(nodes)
			.set({ parentId: target.parentId, name: target.name, updatedAt: sql`now()` })
			.where(eq(nodes.id, batch.rootNodeId));

		const restored = await executor
			.update(nodes)
			.set({ deletedAt: null, deletedBatchId: null })
			.where(and(eq(nodes.deletedBatchId, target.batchId), ownedBy(ownerId)))
			.returning(nodeColumns);
		const root = restored.find((row) => row.id === batch.rootNodeId);

		if (root === undefined) {
			throw new Error(`Trash batch ${target.batchId} lost its top item`);
		}

		return toDriveNode(root);
	} catch (error) {
		throw translateNameConflict(error);
	}
}

async function emptyAll(executor: Executor, ownerId: UserId): Promise<EmptiedTrash> {
	return removeTrashed(executor, ownerId, { kind: 'all' });
}

async function emptyBefore(executor: Executor, ownerId: UserId, cutoff: Date): Promise<EmptiedTrash> {
	return removeOwnBatches(executor, ownerId, lt(trashBatches.trashedAt, cutoff));
}

async function emptyBatches(executor: Executor, ownerId: UserId, batchIds: ReadonlyArray<TrashBatchId>): Promise<EmptiedTrash> {
	return removeOwnBatches(executor, ownerId, inArray(trashBatches.id, [...batchIds]));
}

// The batches go to `removeTrashed` only once they are known to be the owner's: its batch scope
// trusts the ids it is given.
async function removeOwnBatches(executor: Executor, ownerId: UserId, condition: SQL | undefined): Promise<EmptiedTrash> {
	const own = await executor
		.select({ id: trashBatches.id })
		.from(trashBatches)
		.where(and(ownedBy(ownerId, trashBatches.ownerId), condition));

	if (own.length === 0) {
		return { removedItems: 0 };
	}

	const batchIds = await withBatchesInside(
		executor,
		ownerId,
		own.map((batch) => trashBatchIdSchema.parse(batch.id)),
	);

	return removeTrashed(executor, ownerId, { kind: 'batches', batchIds });
}

// A file trashed on its own before its folder keeps a batch of its own inside the folder's. Deleting
// the folder for good takes that batch too: a folder can only go once its children are gone, and left
// behind it would have no batch to show it, purge it or count it.
async function withBatchesInside(executor: Executor, ownerId: UserId, batchIds: ReadonlyArray<TrashBatchId>): Promise<ReadonlyArray<TrashBatchId>> {
	const requested = sql.join(
		batchIds.map((batchId) => sql`${batchId}::uuid`),
		sql`, `,
	);
	const result = await executor.execute(sql`
		with recursive inside as (
			select root.id, root.deleted_batch_id from nodes root
			join trash_batches batch on batch.root_node_id = root.id
			where batch.id in (${requested}) and ${ownedIn('root', ownerId)}
			union all
			select child.id, child.deleted_batch_id from nodes child
			join inside on child.parent_id = inside.id
			where ${ownedIn('child', ownerId)}
		)
		select distinct deleted_batch_id as id from inside where deleted_batch_id is not null
	`);
	const inside = result.rows.map((row) => batchRowSchema.parse(row).id);

	return [...new Set([...batchIds, ...inside])];
}

// Deletes the trashed rows in scope with their files' versions, queues their objects for deletion
// and gives the slots and bytes back.
async function removeTrashed(executor: Executor, ownerId: UserId, scope: TrashScope): Promise<EmptiedTrash> {
	const isInScope = scope.kind === TRASH_SCOPE.all ? undefined : inArray(nodes.deletedBatchId, [...scope.batchIds]);
	const isOwnTrashed = and(ownedBy(ownerId), inTrash(), isInScope);
	const isScopedBatch = scope.kind === TRASH_SCOPE.all ? ownedBy(ownerId, trashBatches.ownerId) : inArray(trashBatches.id, [...scope.batchIds]);
	const [trashed] = await executor
		.select({
			items: count(),
			readyBytes: sql<number>`coalesce(sum(${nodes.sizeBytes}) filter (where ${nodes.status} = 'ready'), 0)::bigint`.mapWith(Number),
			pendingBytes: sql<number>`coalesce(sum(${nodes.sizeBytes}) filter (where ${nodes.status} = 'pending'), 0)::bigint`.mapWith(Number),
		})
		.from(nodes)
		.where(isOwnTrashed);

	if (trashed === undefined) {
		throw new Error('Counting the trashed items returned no row');
	}

	await queuePublishedObjects(executor, ownerId, isOwnTrashed);
	await executor.delete(trashBatches).where(isScopedBatch);
	await executor.delete(shareLinks).where(inArray(shareLinks.nodeId, executor.select({ id: nodes.id }).from(nodes).where(isOwnTrashed)));

	const versionBytes = await dropVersionsOf(executor, ownerId, executor.select({ id: nodes.id }).from(nodes).where(isOwnTrashed));
	const counters = {
		itemCount: sql`${users.itemCount} - ${trashed.items}`,
		usedBytes: sql`${users.usedBytes} - ${trashed.readyBytes + versionBytes}`,
		reservedBytes: sql`${users.reservedBytes} - ${trashed.pendingBytes}`,
	};

	await deleteTrashedNodes(executor, ownerId, scope);
	await executor.update(users).set(counters).where(eq(users.id, ownerId));

	return { removedItems: trashed.items };
}

// parent_id is ON DELETE RESTRICT, checked row by row, so a folder can only go once its
// children are gone: leaves first, one level per round, until nothing trashed in scope is left.
async function deleteTrashedNodes(executor: Executor, ownerId: UserId, scope: TrashScope): Promise<void> {
	const isInScope =
		scope.kind === TRASH_SCOPE.all
			? sql`true`
			: sql`node.deleted_batch_id in (${sql.join(
					scope.batchIds.map((batchId) => sql`${batchId}::uuid`),
					sql`, `,
				)})`;
	let removed: number;

	do {
		const result = await executor.execute(sql`
			with deleted as (
				delete from nodes node
				where ${ownedIn('node', ownerId)} and ${trashedIn('node')} and ${isInScope}
					and not exists (select 1 from nodes child where child.parent_id = node.id)
				returning 1
			)
			select count(*) as removed from deleted
		`);

		removed = countRowSchema.parse(result.rows[0]).removed;
	} while (removed > 0);
}

function originOf(row: {
	readonly originId: string | null;
	readonly originName: string | null;
	readonly originParentId: string | null;
}): NodeLocation | null {
	if (row.originId === null || row.originName === null) {
		return null;
	}

	return { id: toNodeId(row.originId), name: row.originName, isRoot: row.originParentId === null };
}

function toTrashBatch(row: NodeRow & { readonly batchId: string; readonly trashedAt: Date }): TrashBatch {
	return { id: trashBatchIdSchema.parse(row.batchId), root: toDriveNode(row), trashedAt: row.trashedAt };
}
