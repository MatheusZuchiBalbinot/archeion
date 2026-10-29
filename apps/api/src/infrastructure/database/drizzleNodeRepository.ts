import { and, asc, eq, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';

import type { NodeId, UserId } from '@archeion/shared';

import type {
	ListChildrenQuery,
	NewFolder,
	NodeChanges,
	NodeEntry,
	NodeRepository,
	NodeSortKey,
	NodeTransaction,
} from '../../application/nodes/nodeRepository';
import { NameConflictError, NotFoundError } from '../../domain/errors';
import type { DriveNode, Folder, StoredFile } from '../../domain/nodes/node';
import { takeItemSlot, type Executor } from './accountUsage';
import type { Database } from './database';
import { isUniqueViolation } from './postgresErrors';
import { toDriveNode, toFolder, toStoredFile, type NodeRow } from './rowMapping';
import { nodes, users } from './schema';

const UNIQUE_NAME_CONSTRAINT = 'nodes_unique_name_in_parent';

export const nodeColumns = {
	id: nodes.id,
	ownerId: nodes.ownerId,
	parentId: nodes.parentId,
	kind: nodes.kind,
	name: nodes.name,
	sizeBytes: nodes.sizeBytes,
	contentType: nodes.contentType,
	storageKey: nodes.storageKey,
	createdAt: nodes.createdAt,
	updatedAt: nodes.updatedAt,
	starredAt: nodes.starredAt,
};

// Folders, and files whose content was checked, outside the trash: what the drive shows.
export const isVisible = and(or(eq(nodes.kind, 'folder'), eq(nodes.status, 'ready')), isNull(nodes.deletedAt));

// Rows of the recursive query, which Drizzle returns untyped and in snake_case.
const ancestryRowSchema = z.object({
	id: z.string(),
	owner_id: z.string(),
	parent_id: z.string().nullable(),
	name: z.string(),
	created_at: z.coerce.date(),
	updated_at: z.coerce.date(),
	starred_at: z.coerce.date().nullable(),
});

const existsRowSchema = z.object({ found: z.boolean() });

export function createNodeRepository(database: Database): NodeRepository {
	return {
		findOwnedFolder: (ownerId, folderId) => findOwnedFolder(database, ownerId, folderId),
		findOwnedFile: (ownerId, fileId) => findOwnedFile(database, ownerId, fileId),
		createFolder: (folder) => createFolder(database, folder),
		listChildren: (query) => listChildren(database, query),
		listAncestry: (ownerId, folderId) => listAncestry(database, ownerId, folderId),
		setStarred: (ownerId, nodeId, isStarred) => setStarred(database, ownerId, nodeId, isStarred),
		runExclusive,
	};

	function runExclusive<T>(ownerId: UserId, work: (transaction: NodeTransaction) => Promise<T>): Promise<T> {
		return database.transaction(async (transaction) => {
			// The owner's row is the lock: every move of this owner waits for the previous one.
			await transaction.select({ id: users.id }).from(users).where(eq(users.id, ownerId)).for('update');

			return work(bindTransaction(transaction, ownerId));
		});
	}
}

/**
 * Turns a unique-name violation into the domain's NameConflictError; leaves any other error as is.
 */
export function translateNameConflict(error: unknown): unknown {
	if (isUniqueViolation(error, UNIQUE_NAME_CONSTRAINT)) {
		return new NameConflictError('An item with this name already exists here', { cause: error });
	}

	return error;
}

/**
 * Throws NotFoundError unless the folder is the owner's and outside the trash. Called after the
 * owner's row is locked, so a folder cannot go to the trash between this check and the insert.
 */
export async function assertOwnFolder(executor: Executor, ownerId: UserId, folderId: NodeId): Promise<void> {
	const folder = await findOwnedFolder(executor, ownerId, folderId);

	if (folder === null) {
		throw new NotFoundError('Parent folder not found');
	}
}

function bindTransaction(executor: Executor, ownerId: UserId): NodeTransaction {
	return {
		findOwnedNode: (nodeId) => findOwnedNode(executor, ownerId, nodeId),
		findOwnedFolder: (folderId) => findOwnedFolder(executor, ownerId, folderId),
		isSelfOrDescendant: (candidateId, ancestorId) => isSelfOrDescendant(executor, candidateId, ancestorId),
		update: (nodeId, changes) => updateNode(executor, ownerId, nodeId, changes),
	};
}

async function findOwnedNode(executor: Executor, ownerId: UserId, nodeId: NodeId): Promise<DriveNode | null> {
	const isOwnVisibleNode = and(eq(nodes.id, nodeId), eq(nodes.ownerId, ownerId), isVisible);
	const [row] = await executor.select(nodeColumns).from(nodes).where(isOwnVisibleNode);

	return row === undefined ? null : toDriveNode(row);
}

async function findOwnedFolder(executor: Executor, ownerId: UserId, folderId: NodeId): Promise<Folder | null> {
	const isOwnFolder = and(eq(nodes.id, folderId), eq(nodes.ownerId, ownerId), eq(nodes.kind, 'folder'), isNull(nodes.deletedAt));
	const [row] = await executor.select(nodeColumns).from(nodes).where(isOwnFolder);

	return row === undefined ? null : toFolder(row);
}

async function findOwnedFile(executor: Executor, ownerId: UserId, fileId: NodeId): Promise<StoredFile | null> {
	const isOwnReadyFile = and(eq(nodes.id, fileId), eq(nodes.ownerId, ownerId), eq(nodes.kind, 'file'), isVisible);
	const [row] = await executor.select(nodeColumns).from(nodes).where(isOwnReadyFile);

	return row === undefined ? null : toStoredFile(row);
}

async function createFolder(database: Database, folder: NewFolder): Promise<Folder> {
	const values = { ownerId: folder.ownerId, parentId: folder.parentId, kind: 'folder' as const, name: folder.name };

	try {
		return await database.transaction(async (transaction) => {
			await takeItemSlot(transaction, folder.ownerId, folder.itemLimit);
			await assertOwnFolder(transaction, folder.ownerId, folder.parentId);

			const [row] = await transaction.insert(nodes).values(values).returning(nodeColumns);

			if (row === undefined) {
				throw new Error('Inserting the folder returned no row');
			}

			return toFolder(row);
		});
	} catch (error) {
		throw translateNameConflict(error);
	}
}

async function listChildren(executor: Executor, query: ListChildrenQuery): Promise<ReadonlyArray<NodeEntry>> {
	const isAfterCursor = query.after === null ? undefined : comesAfter(query.after);
	const isListedChild = and(eq(nodes.ownerId, query.ownerId), eq(nodes.parentId, query.parentId), isVisible, isAfterCursor);
	const rows = await executor
		.select({ ...nodeColumns, kindOrder: nodes.kindOrder, nameKey: nodes.nameKey })
		.from(nodes)
		.where(isListedChild)
		.orderBy(asc(nodes.kindOrder), asc(nodes.nameKey), asc(nodes.id))
		.limit(query.limit);

	return rows.map(toNodeEntry);
}

async function listAncestry(executor: Executor, ownerId: UserId, folderId: NodeId): Promise<ReadonlyArray<Folder>> {
	// Starts from a folder only: a file has no path of its own to list.
	const result = await executor.execute(sql`
		with recursive ancestry as (
			select id, owner_id, parent_id, name, created_at, updated_at, starred_at, 0 as depth
			from nodes
			where id = ${folderId} and owner_id = ${ownerId} and kind = 'folder' and deleted_at is null
			union all
			select parent.id, parent.owner_id, parent.parent_id, parent.name, parent.created_at, parent.updated_at, parent.starred_at, ancestry.depth + 1
			from nodes parent
			join ancestry on parent.id = ancestry.parent_id
		)
		select id, owner_id, parent_id, name, created_at, updated_at, starred_at from ancestry order by depth desc
	`);

	return result.rows.map(parseAncestryRow);
}

async function setStarred(executor: Executor, ownerId: UserId, nodeId: NodeId, isStarred: boolean): Promise<DriveNode | null> {
	// One UPDATE, so no lock: starring never breaks a rule another request relies on.
	const starredAt = isStarred ? sql`coalesce(${nodes.starredAt}, now())` : null;
	const isOwnStarrableNode = and(eq(nodes.id, nodeId), eq(nodes.ownerId, ownerId), isVisible, isNotNull(nodes.parentId));
	const [row] = await executor.update(nodes).set({ starredAt }).where(isOwnStarrableNode).returning(nodeColumns);

	return row === undefined ? null : toDriveNode(row);
}

async function isSelfOrDescendant(executor: Executor, candidateId: NodeId, ancestorId: NodeId): Promise<boolean> {
	// Walks up from the candidate: it is inside the ancestor when the ancestor shows up on the way to the root.
	const result = await executor.execute(sql`
		with recursive chain as (
			select id, parent_id from nodes where id = ${candidateId}
			union all
			select parent.id, parent.parent_id from nodes parent join chain on parent.id = chain.parent_id
		)
		select exists (select 1 from chain where id = ${ancestorId}) as found
	`);
	const [row] = result.rows;

	return existsRowSchema.parse(row).found;
}

async function updateNode(executor: Executor, ownerId: UserId, nodeId: NodeId, changes: NodeChanges): Promise<DriveNode> {
	const values = { name: changes.name, parentId: changes.parentId, updatedAt: sql`now()` };

	try {
		const [row] = await executor
			.update(nodes)
			.set(values)
			.where(and(eq(nodes.id, nodeId), eq(nodes.ownerId, ownerId)))
			.returning(nodeColumns);

		if (row === undefined) {
			throw new Error('Updating the node returned no row');
		}

		return toDriveNode(row);
	} catch (error) {
		throw translateNameConflict(error);
	}
}

// Keyset pagination: strictly after the last row of the previous page, in listing order. A row
// comparison, which the (parent_id, kind_order, name_key, id) index serves directly.
function comesAfter(sortKey: NodeSortKey): SQL {
	return sql`(${nodes.kindOrder}, ${nodes.nameKey}, ${nodes.id}) > (${sortKey.kindOrder}, ${sortKey.nameKey}, ${sortKey.id}::uuid)`;
}

function toNodeEntry(row: NodeRow & { readonly kindOrder: number; readonly nameKey: string }): NodeEntry {
	const node = toDriveNode(row);

	return { node, sortKey: { kindOrder: row.kindOrder, nameKey: row.nameKey, id: node.id } };
}

function parseAncestryRow(row: unknown): Folder {
	const parsed = ancestryRowSchema.parse(row);
	const nodeRow = {
		id: parsed.id,
		ownerId: parsed.owner_id,
		parentId: parsed.parent_id,
		kind: 'folder' as const,
		name: parsed.name,
		sizeBytes: null,
		contentType: null,
		storageKey: null,
		createdAt: parsed.created_at,
		updatedAt: parsed.updated_at,
		starredAt: parsed.starred_at,
	};

	return toFolder(nodeRow);
}
