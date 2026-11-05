import { and, asc, desc, eq, inArray, isNotNull, isNull, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';

import type { FolderColor, NodeId, SortField, UserId } from '@archeion/shared';

import type {
	ChildEntry,
	ChildrenOrder,
	ChildrenSortKey,
	ListChildrenQuery,
	NewFolder,
	NodeChanges,
	NodeRepository,
	NodeTransaction,
} from '../../application/nodes/nodeRepository';
import { NameConflictError, NotFoundError } from '../../domain/errors';
import type { DriveNode, Folder, StoredFile } from '../../domain/nodes/node';
import { isOutsideTrash, isVisible, notTrashedIn, reachableBy, reachableIn } from './access';
import { takeItemSlot, type Executor } from './accountUsage';
import type { Database } from './database';
import { itemTypeIs, nameContains } from './nodeFilters';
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
	color: nodes.color,
};

// Rows of the recursive query, which Drizzle returns untyped and in snake_case.
const ancestryRowSchema = z.object({
	id: z.string(),
	owner_id: z.string(),
	parent_id: z.string().nullable(),
	name: z.string(),
	created_at: z.coerce.date(),
	updated_at: z.coerce.date(),
	starred_at: z.coerce.date().nullable(),
	color: z.string().nullable(),
});

const existsRowSchema = z.object({ found: z.boolean() });

// What each order sorts by inside its kind (a folder has no size: 0 leaves folders by name).
const SORT_VALUES: Readonly<Record<SortField, SQL>> = {
	name: sql`${nodes.nameKey}`,
	modified: sql`${nodes.updatedAt}`,
	size: sql`coalesce(${nodes.sizeBytes}, 0)`,
};

// A cursor carries the value as text; this reads it back as the column's type.
const CURSOR_VALUE_CASTS: Readonly<Record<SortField, (value: string) => SQL>> = {
	name: (value) => sql`${value}`,
	modified: (value) => sql`${value}::timestamptz`,
	size: (value) => sql`${value}::bigint`,
};

export function createNodeRepository(database: Database): NodeRepository {
	return {
		findOwnedFolder: (ownerId, folderId) => findOwnedFolder(database, ownerId, folderId),
		findOwnedFile: (ownerId, fileId) => findOwnedFile(database, ownerId, fileId),
		findOwnedNodes: (ownerId, nodeIds) => findOwnedNodes(database, ownerId, nodeIds),
		findTakenNames: (ownerId, folderId, names) => findTakenNames(database, ownerId, folderId, names),
		createFolder: (folder) => createFolder(database, folder),
		listChildren: (query) => listChildren(database, query),
		listAncestry: (ownerId, folderId) => listAncestry(database, ownerId, folderId),
		setStarred: (ownerId, nodeId, isStarred) => setStarred(database, ownerId, nodeId, isStarred),
		setFolderColor: (ownerId, folderId, color) => setFolderColor(database, ownerId, folderId, color),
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

export async function findOwnedFile(executor: Executor, ownerId: UserId, fileId: NodeId): Promise<StoredFile | null> {
	const isOwnReadyFile = and(eq(nodes.id, fileId), reachableBy(ownerId), eq(nodes.kind, 'file'), isVisible);
	const [row] = await executor.select(nodeColumns).from(nodes).where(isOwnReadyFile);

	return row === undefined ? null : toStoredFile(row);
}

function bindTransaction(executor: Executor, ownerId: UserId): NodeTransaction {
	return {
		findOwnedNode: (nodeId) => findOwnedNode(executor, ownerId, nodeId),
		findOwnedFolder: (folderId) => findOwnedFolder(executor, ownerId, folderId),
		isSelfOrDescendant: (candidateId, ancestorId) => isSelfOrDescendant(executor, candidateId, ancestorId),
		update: (nodeId, changes) => updateNode(executor, ownerId, nodeId, changes),
	};
}

async function findOwnedNodes(executor: Executor, ownerId: UserId, nodeIds: ReadonlyArray<NodeId>): Promise<ReadonlyArray<DriveNode>> {
	if (nodeIds.length === 0) {
		return [];
	}

	const rows = await executor
		.select(nodeColumns)
		.from(nodes)
		.where(and(inArray(nodes.id, [...nodeIds]), reachableBy(ownerId), isVisible));

	return rows.map(toDriveNode);
}

// The same test as the unique index: pending uploads hold their name too, the trash does not.
async function findTakenNames(executor: Executor, ownerId: UserId, folderId: NodeId, names: ReadonlyArray<string>): Promise<ReadonlySet<string>> {
	if (names.length === 0) {
		return new Set();
	}

	const keys = names.map((name) => name.toLowerCase());
	const rows = await executor
		.select({ nameKey: nodes.nameKey })
		.from(nodes)
		.where(and(eq(nodes.parentId, folderId), reachableBy(ownerId), isOutsideTrash, isNull(nodes.replacesId), inArray(nodes.nameKey, keys)));
	const taken = new Set(rows.map((row) => row.nameKey));

	return new Set(names.filter((name) => taken.has(name.toLowerCase())));
}

async function findOwnedNode(executor: Executor, ownerId: UserId, nodeId: NodeId): Promise<DriveNode | null> {
	const isOwnVisibleNode = and(eq(nodes.id, nodeId), reachableBy(ownerId), isVisible);
	const [row] = await executor.select(nodeColumns).from(nodes).where(isOwnVisibleNode);

	return row === undefined ? null : toDriveNode(row);
}

async function findOwnedFolder(executor: Executor, ownerId: UserId, folderId: NodeId): Promise<Folder | null> {
	const isOwnFolder = and(eq(nodes.id, folderId), reachableBy(ownerId), eq(nodes.kind, 'folder'), isNull(nodes.deletedAt));
	const [row] = await executor.select(nodeColumns).from(nodes).where(isOwnFolder);

	return row === undefined ? null : toFolder(row);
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

async function listChildren(executor: Executor, query: ListChildrenQuery): Promise<ReadonlyArray<ChildEntry>> {
	const sortValue = SORT_VALUES[query.order.field];
	const inDirection = query.order.direction === 'asc' ? asc : desc;
	const isAfterCursor = query.after === null ? undefined : comesAfter(query.order, query.after);
	const { text, type } = query.filter;
	const isFiltered = and(text === null ? undefined : nameContains(text), type === null ? undefined : itemTypeIs(type));
	const isListedChild = and(reachableBy(query.ownerId), eq(nodes.parentId, query.parentId), isVisible, isFiltered, isAfterCursor);
	const rows = await executor
		.select({ ...nodeColumns, kindOrder: nodes.kindOrder, nameKey: nodes.nameKey, sortValue: sql<string>`(${sortValue})::text` })
		.from(nodes)
		.where(isListedChild)
		.orderBy(asc(nodes.kindOrder), inDirection(sortValue), inDirection(nodes.nameKey), inDirection(nodes.id))
		.limit(query.limit);

	return rows.map(toChildEntry);
}

async function listAncestry(executor: Executor, ownerId: UserId, folderId: NodeId): Promise<ReadonlyArray<Folder>> {
	// Starts from a folder only: a file has no path of its own to list.
	const result = await executor.execute(sql`
		with recursive ancestry as (
			select id, owner_id, parent_id, name, created_at, updated_at, starred_at, color, 0 as depth
			from nodes
			where id = ${folderId} and ${reachableIn('nodes', ownerId)} and kind = 'folder' and ${notTrashedIn('nodes')}
			union all
			select parent.id, parent.owner_id, parent.parent_id, parent.name, parent.created_at, parent.updated_at, parent.starred_at, parent.color, ancestry.depth + 1
			from nodes parent
			join ancestry on parent.id = ancestry.parent_id
		)
		select id, owner_id, parent_id, name, created_at, updated_at, starred_at, color from ancestry order by depth desc
	`);

	return result.rows.map(parseAncestryRow);
}

async function setStarred(executor: Executor, ownerId: UserId, nodeId: NodeId, isStarred: boolean): Promise<DriveNode | null> {
	// One UPDATE, so no lock: starring never breaks a rule another request relies on.
	const starredAt = isStarred ? sql`coalesce(${nodes.starredAt}, now())` : null;
	const isOwnStarrableNode = and(eq(nodes.id, nodeId), reachableBy(ownerId), isVisible, isNotNull(nodes.parentId));
	const [row] = await executor.update(nodes).set({ starredAt }).where(isOwnStarrableNode).returning(nodeColumns);

	return row === undefined ? null : toDriveNode(row);
}

async function setFolderColor(executor: Executor, ownerId: UserId, folderId: NodeId, color: FolderColor | null): Promise<Folder | null> {
	const isOwnFolder = and(eq(nodes.id, folderId), reachableBy(ownerId), eq(nodes.kind, 'folder'), isNull(nodes.deletedAt), isNotNull(nodes.parentId));
	const [row] = await executor.update(nodes).set({ color }).where(isOwnFolder).returning(nodeColumns);

	return row === undefined ? null : toFolder(row);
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
			.where(and(eq(nodes.id, nodeId), reachableBy(ownerId)))
			.returning(nodeColumns);

		if (row === undefined) {
			throw new Error('Updating the node returned no row');
		}

		return toDriveNode(row);
	} catch (error) {
		throw translateNameConflict(error);
	}
}

// Keyset pagination: strictly after the last row of the previous page, in listing order. Folders
// always come first, whatever the direction, so the kind is compared on its own.
function comesAfter(order: ChildrenOrder, sortKey: ChildrenSortKey): SQL {
	const operator = order.direction === 'asc' ? sql`>` : sql`<`;
	const value = CURSOR_VALUE_CASTS[order.field](sortKey.value);
	const isLaterInKind = sql`(${SORT_VALUES[order.field]}, ${nodes.nameKey}, ${nodes.id}) ${operator} (${value}, ${sortKey.nameKey}, ${sortKey.id}::uuid)`;

	return sql`(${nodes.kindOrder} > ${sortKey.kindOrder} or (${nodes.kindOrder} = ${sortKey.kindOrder} and ${isLaterInKind}))`;
}

function toChildEntry(row: NodeRow & { readonly kindOrder: number; readonly nameKey: string; readonly sortValue: string }): ChildEntry {
	const node = toDriveNode(row);

	return { node, sortKey: { kindOrder: row.kindOrder, value: row.sortValue, nameKey: row.nameKey, id: node.id } };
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
		color: parsed.color,
	};

	return toFolder(nodeRow);
}
