import { randomUUID } from 'node:crypto';
import { and, desc, eq, inArray, isNotNull, isNull, lt, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';

import { trashBatchIdSchema, type NodeId, type TrashBatchId, type UserId } from '@archeion/shared';

import type { NodeLocation } from '../../application/shared/located';
import type {
	EmptiedTrash,
	ListedTrashBatch,
	ListTrashQuery,
	NameHolder,
	RestoreTarget,
	TrashBatch,
	TrashedSubtree,
	TrashRepository,
	TrashTransaction,
} from '../../application/trash/trashRepository';
import type { DriveNode, Folder } from '../../domain/nodes/node';
import { isVisible, notTrashedIn, ownedBy, ownedIn, reachableBy, reachableIn } from './access';
import type { Executor } from './accountUsage';
import type { Database } from './database';
import { nodeColumns, translateNameConflict } from './drizzleNodeRepository';
import { dropVersionsOf } from './fileVersionRows';
import { instantText } from './locatedRows';
import { nameContains } from './nodeFilters';
import { toDriveNode, toFolder, toNodeId, toUserId, type NodeRow } from './rowMapping';
import { nodes, objectDeletions, shareLinks, trashBatches, users } from './schema';

// Everything in the owner's trash, or only some batches of it.
type TrashScope = { readonly kind: 'all' } | { readonly kind: 'batches'; readonly batchIds: ReadonlyArray<string> };

type TrashedRow = {
	readonly kind: 'folder' | 'file';
	readonly status: 'pending' | 'ready' | null;
	readonly sizeBytes: number | null;
	readonly storageKey: string | null;
};

// The folder a trashed item was in.
const origin = alias(nodes, 'origin');
const batchColumns = { batchId: trashBatches.id, trashedAt: trashBatches.trashedAt, ...nodeColumns };
const countRowSchema = z.object({ removed: z.coerce.number() });

export function createTrashRepository(database: Database): TrashRepository {
	return { runExclusive, listBatches, listOwnersWithBatchesBefore };

	function runExclusive<T>(ownerId: UserId, work: (transaction: TrashTransaction) => Promise<T>): Promise<T> {
		return database.transaction(async (transaction) => {
			// The owner's row is the lock shared with moves and with every creation.
			await transaction.select({ id: users.id }).from(users).where(eq(users.id, ownerId)).for('update');

			return work(bindTransaction(transaction, ownerId));
		});
	}

	async function listOwnersWithBatchesBefore(cutoff: Date): Promise<ReadonlyArray<UserId>> {
		const rows = await database.selectDistinct({ ownerId: trashBatches.ownerId }).from(trashBatches).where(lt(trashBatches.trashedAt, cutoff));

		return rows.map((row) => toUserId(row.ownerId));
	}

	async function listBatches(query: ListTrashQuery): Promise<ReadonlyArray<ListedTrashBatch>> {
		const after = query.after;
		const isBeforeCursor =
			after === null ? undefined : sql`(${trashBatches.trashedAt}, ${trashBatches.id}) < (${after.trashedAt}::timestamptz, ${after.id}::uuid)`;
		const isNamed = query.text === null ? undefined : nameContains(query.text);
		const rows = await database
			.select({
				...batchColumns,
				cursorAt: instantText(trashBatches.trashedAt),
				originId: origin.id,
				originName: origin.name,
				originParentId: origin.parentId,
			})
			.from(trashBatches)
			.innerJoin(nodes, eq(nodes.id, trashBatches.rootNodeId))
			.leftJoin(origin, and(eq(origin.id, nodes.parentId), isNull(origin.deletedAt)))
			.where(and(eq(trashBatches.ownerId, query.ownerId), isBeforeCursor, isNamed))
			.orderBy(desc(trashBatches.trashedAt), desc(trashBatches.id))
			.limit(query.limit);

		return rows.map((row) => ({ ...toTrashBatch(row), origin: originOf(row), cursorAt: row.cursorAt }));
	}
}

// The unique index decides what holds a name: anything outside the trash, pending uploads included,
// except the uploads of a new version.
export async function findNameHolder(executor: Executor, ownerId: UserId, parentId: NodeId, name: string): Promise<NameHolder | null> {
	const holdsName = and(
		ownedBy(ownerId),
		eq(nodes.parentId, parentId),
		isNull(nodes.deletedAt),
		isNull(nodes.replacesId),
		sql`${nodes.nameKey} = lower(${name})`,
	);
	const [row] = await executor.select({ id: nodes.id, kind: nodes.kind }).from(nodes).where(holdsName);

	return row === undefined ? null : { id: toNodeId(row.id), kind: row.kind };
}

export async function trashSubtree(executor: Executor, ownerId: UserId, nodeId: NodeId): Promise<TrashedSubtree> {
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

	return { batchId, endedLinks: { shareLinks: endedShareLinks.rowCount ?? 0, uploadLinks: endedUploadLinks.rowCount ?? 0 } };
}

function bindTransaction(executor: Executor, ownerId: UserId): TrashTransaction {
	return {
		findVisibleNode: (nodeId) => findVisibleNode(executor, ownerId, nodeId),
		findVisibleFolder: (folderId) => findVisibleFolder(executor, ownerId, folderId),
		findRootFolder: () => findRootFolder(executor, ownerId),
		findBatch: (batchId) => findBatch(executor, ownerId, batchId),
		findNameHolder: (parentId, name) => findNameHolder(executor, ownerId, parentId, name),
		trash: (nodeId) => trashSubtree(executor, ownerId, nodeId),
		restore: (target) => restoreBatch(executor, ownerId, target),
		emptyAll: () => emptyAll(executor, ownerId),
		emptyBefore: (cutoff) => emptyBefore(executor, ownerId, cutoff),
		emptyBatches: (batchIds) => emptyBatches(executor, ownerId, batchIds),
	};
}

async function findVisibleNode(executor: Executor, ownerId: UserId, nodeId: NodeId): Promise<DriveNode | null> {
	const [row] = await executor
		.select(nodeColumns)
		.from(nodes)
		.where(and(eq(nodes.id, nodeId), reachableBy(ownerId), isVisible));

	return row === undefined ? null : toDriveNode(row);
}

async function findVisibleFolder(executor: Executor, ownerId: UserId, folderId: NodeId): Promise<Folder | null> {
	const node = await findVisibleNode(executor, ownerId, folderId);

	return node?.kind === 'folder' ? node : null;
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
		.where(and(eq(trashBatches.id, batchId), eq(trashBatches.ownerId, ownerId)));

	return row === undefined ? null : toTrashBatch(row);
}

async function restoreBatch(executor: Executor, ownerId: UserId, target: RestoreTarget): Promise<DriveNode> {
	const [batch] = await executor
		.delete(trashBatches)
		.where(and(eq(trashBatches.id, target.batchId), eq(trashBatches.ownerId, ownerId)))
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
		.where(and(eq(trashBatches.ownerId, ownerId), condition));

	if (own.length === 0) {
		return { removedItems: 0 };
	}

	return removeTrashed(executor, ownerId, { kind: 'batches', batchIds: own.map((batch) => batch.id) });
}

// Deletes the trashed rows in scope with their files' versions, queues their objects for deletion
// and gives the slots and bytes back.
async function removeTrashed(executor: Executor, ownerId: UserId, scope: TrashScope): Promise<EmptiedTrash> {
	const isInScope = scope.kind === 'all' ? undefined : inArray(nodes.deletedBatchId, [...scope.batchIds]);
	const isOwnTrashed = and(ownedBy(ownerId), isNotNull(nodes.deletedAt), isInScope);
	const isScopedBatch = scope.kind === 'all' ? eq(trashBatches.ownerId, ownerId) : inArray(trashBatches.id, [...scope.batchIds]);
	const trashed = await executor
		.select({ kind: nodes.kind, status: nodes.status, sizeBytes: nodes.sizeBytes, storageKey: nodes.storageKey })
		.from(nodes)
		.where(isOwnTrashed);
	const storageKeys = trashed.flatMap(publishedKeyOf);

	if (storageKeys.length > 0) {
		const queued = storageKeys.map((storageKey) => ({ storageKey, ownerId }));

		await executor.insert(objectDeletions).values(queued).onConflictDoNothing();
	}

	await executor.delete(trashBatches).where(isScopedBatch);
	await executor.delete(shareLinks).where(inArray(shareLinks.nodeId, executor.select({ id: nodes.id }).from(nodes).where(isOwnTrashed)));

	const versionBytes = await dropVersionsOf(executor, ownerId, executor.select({ id: nodes.id }).from(nodes).where(isOwnTrashed));

	await deleteTrashedNodes(executor, ownerId, scope);
	await executor
		.update(users)
		.set({
			itemCount: sql`${users.itemCount} - ${trashed.length}`,
			usedBytes: sql`${users.usedBytes} - ${sumSizes(trashed, 'ready') + versionBytes}`,
			reservedBytes: sql`${users.reservedBytes} - ${sumSizes(trashed, 'pending')}`,
		})
		.where(eq(users.id, ownerId));

	return { removedItems: trashed.length };
}

// parent_id is ON DELETE RESTRICT, checked row by row, so a folder can only go once its
// children are gone: leaves first, one level per round, until nothing trashed in scope is left.
async function deleteTrashedNodes(executor: Executor, ownerId: UserId, scope: TrashScope): Promise<void> {
	const isInScope =
		scope.kind === 'all'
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
				where ${ownedIn('node', ownerId)} and node.deleted_at is not null and ${isInScope}
					and not exists (select 1 from nodes child where child.parent_id = node.id)
				returning 1
			)
			select count(*) as removed from deleted
		`);

		removed = countRowSchema.parse(result.rows[0]).removed;
	} while (removed > 0);
}

// Only published files have an object to delete; a pending upload's bytes expire under pending/.
function publishedKeyOf(row: TrashedRow): ReadonlyArray<string> {
	return row.status === 'ready' && row.storageKey !== null ? [row.storageKey] : [];
}

function sumSizes(rows: ReadonlyArray<TrashedRow>, status: 'pending' | 'ready'): number {
	return rows.reduce((total, row) => total + (row.status === status ? (row.sizeBytes ?? 0) : 0), 0);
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
