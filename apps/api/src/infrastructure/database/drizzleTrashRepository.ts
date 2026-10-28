import { randomUUID } from 'node:crypto';
import { and, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';

import { trashBatchIdSchema, type NodeId, type TrashBatchId, type UserId } from '@archeion/shared';

import type {
	EmptiedTrash,
	ListTrashQuery,
	NameHolder,
	RestoreTarget,
	TrashBatch,
	TrashRepository,
	TrashTransaction,
} from '../../application/trash/trashRepository';
import { storageKeySchema, type StorageKey } from '../../domain/files/storageKey';
import type { DriveNode, Folder } from '../../domain/nodes/node';
import type { Executor } from './accountUsage';
import type { Database } from './database';
import { isVisible, nodeColumns, translateNameConflict } from './drizzleNodeRepository';
import { toDriveNode, toFolder, toNodeId, type NodeRow } from './rowMapping';
import { nodes, objectDeletions, shareLinks, trashBatches, users } from './schema';

type TrashedRow = {
	readonly kind: 'folder' | 'file';
	readonly status: 'pending' | 'ready' | null;
	readonly sizeBytes: number | null;
	readonly storageKey: string | null;
};

const batchColumns = { batchId: trashBatches.id, trashedAt: trashBatches.trashedAt, ...nodeColumns };
const countRowSchema = z.object({ removed: z.coerce.number() });
// Enough for the 10,000 items an account may hold.
const MAX_QUEUED_DELETIONS = 10_000;

export function createTrashRepository(database: Database): TrashRepository {
	return { runExclusive, listBatches, listQueuedDeletions, forgetQueuedDeletions };

	function runExclusive<T>(ownerId: UserId, work: (transaction: TrashTransaction) => Promise<T>): Promise<T> {
		return database.transaction(async (transaction) => {
			// The owner's row is the lock shared with moves and with every creation.
			await transaction.select({ id: users.id }).from(users).where(eq(users.id, ownerId)).for('update');

			return work(bindTransaction(transaction, ownerId));
		});
	}

	async function listBatches(query: ListTrashQuery): Promise<ReadonlyArray<TrashBatch>> {
		const after = query.after;
		const isBeforeCursor =
			after === null ? undefined : sql`(${trashBatches.trashedAt}, ${trashBatches.id}) < (${after.trashedAt}, ${after.id}::uuid)`;
		const rows = await database
			.select(batchColumns)
			.from(trashBatches)
			.innerJoin(nodes, eq(nodes.id, trashBatches.rootNodeId))
			.where(and(eq(trashBatches.ownerId, query.ownerId), isBeforeCursor))
			.orderBy(desc(trashBatches.trashedAt), desc(trashBatches.id))
			.limit(query.limit);

		return rows.map(toTrashBatch);
	}

	async function listQueuedDeletions(ownerId: UserId): Promise<ReadonlyArray<StorageKey>> {
		const rows = await database
			.select({ storageKey: objectDeletions.storageKey })
			.from(objectDeletions)
			.where(eq(objectDeletions.ownerId, ownerId))
			.limit(MAX_QUEUED_DELETIONS);

		return rows.map((row) => storageKeySchema.parse(row.storageKey));
	}

	async function forgetQueuedDeletions(storageKeys: ReadonlyArray<StorageKey>): Promise<void> {
		if (storageKeys.length === 0) {
			return;
		}

		await database.delete(objectDeletions).where(inArray(objectDeletions.storageKey, [...storageKeys]));
	}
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
	};
}

async function findVisibleNode(executor: Executor, ownerId: UserId, nodeId: NodeId): Promise<DriveNode | null> {
	const [row] = await executor
		.select(nodeColumns)
		.from(nodes)
		.where(and(eq(nodes.id, nodeId), eq(nodes.ownerId, ownerId), isVisible));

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
		.where(and(eq(nodes.ownerId, ownerId), isNull(nodes.parentId)));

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

// The unique index decides what holds a name: anything outside the trash, pending uploads included.
async function findNameHolder(executor: Executor, ownerId: UserId, parentId: NodeId, name: string): Promise<NameHolder | null> {
	const holdsName = and(eq(nodes.ownerId, ownerId), eq(nodes.parentId, parentId), isNull(nodes.deletedAt), sql`${nodes.nameKey} = lower(${name})`);
	const [row] = await executor.select({ id: nodes.id, kind: nodes.kind }).from(nodes).where(holdsName);

	return row === undefined ? null : { id: toNodeId(row.id), kind: row.kind };
}

async function trashSubtree(executor: Executor, ownerId: UserId, nodeId: NodeId): Promise<TrashBatchId> {
	const batchId = trashBatchIdSchema.parse(randomUUID());

	// The whole subtree shares the batch, pending uploads included, so it comes back, or goes, together.
	await executor.execute(sql`
		with recursive subtree as (
			select id from nodes where id = ${nodeId} and owner_id = ${ownerId} and deleted_at is null
			union all
			select child.id from nodes child join subtree on child.parent_id = subtree.id where child.deleted_at is null
		)
		update nodes set deleted_at = now(), deleted_batch_id = ${batchId} where id in (select id from subtree)
	`);
	await executor.insert(trashBatches).values({ id: batchId, ownerId, rootNodeId: nodeId });
	// Trashing cuts access: the links stop working now, and a restore does not bring them back.
	await executor.execute(sql`
		update share_links set revoked_at = now()
		where revoked_at is null and node_id in (select id from nodes where deleted_batch_id = ${batchId})
	`);

	return batchId;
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
			.where(and(eq(nodes.deletedBatchId, target.batchId), eq(nodes.ownerId, ownerId)))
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
	const isOwnTrashed = and(eq(nodes.ownerId, ownerId), isNotNull(nodes.deletedAt));
	const trashed = await executor
		.select({ kind: nodes.kind, status: nodes.status, sizeBytes: nodes.sizeBytes, storageKey: nodes.storageKey })
		.from(nodes)
		.where(isOwnTrashed);
	const storageKeys = trashed.flatMap(publishedKeyOf);

	if (storageKeys.length > 0) {
		const queued = storageKeys.map((storageKey) => ({ storageKey, ownerId }));

		await executor.insert(objectDeletions).values(queued).onConflictDoNothing();
	}

	await executor.delete(trashBatches).where(eq(trashBatches.ownerId, ownerId));
	await executor.delete(shareLinks).where(inArray(shareLinks.nodeId, executor.select({ id: nodes.id }).from(nodes).where(isOwnTrashed)));
	await deleteTrashedNodes(executor, ownerId);
	await executor
		.update(users)
		.set({
			itemCount: sql`${users.itemCount} - ${trashed.length}`,
			usedBytes: sql`${users.usedBytes} - ${sumSizes(trashed, 'ready')}`,
			reservedBytes: sql`${users.reservedBytes} - ${sumSizes(trashed, 'pending')}`,
		})
		.where(eq(users.id, ownerId));

	return { removedItems: trashed.length };
}

// parent_id is ON DELETE RESTRICT, checked row by row, so a folder can only go once its
// children are gone: leaves first, one level per round, until nothing trashed is left.
async function deleteTrashedNodes(executor: Executor, ownerId: UserId): Promise<void> {
	let removed: number;

	do {
		const result = await executor.execute(sql`
			with deleted as (
				delete from nodes node
				where node.owner_id = ${ownerId} and node.deleted_at is not null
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

function toTrashBatch(row: NodeRow & { readonly batchId: string; readonly trashedAt: Date }): TrashBatch {
	return { id: trashBatchIdSchema.parse(row.batchId), root: toDriveNode(row), trashedAt: row.trashedAt };
}
