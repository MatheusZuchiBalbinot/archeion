import { and, asc, desc, eq, inArray, isNotNull, isNull, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';

import { SORT_DIRECTION, type FolderColor, type NodeId, type SortField, type UserId } from '@archeion/shared';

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
import type { DriveNode, Folder } from '../../domain/nodes/node';
import { isOpenFolder, isOutsideTrash, isVisible, notTrashedIn, reachableBy, reachableIn, visibleIn } from './access';
import { lockOwner, takeItemSlot } from './accountUsage';
import type { Database, Executor } from './database';
import { itemTypeIs, nameContains } from './nodeFilters';
import { assertOwnFolder, findOwnedFile, findOwnedFolder, findOwnedNode, findOwnedTrashedFile, nodeColumns, translateNameConflict } from './nodeRows';
import { toDriveNode, toFolder, type NodeRow } from './rowMapping';
import { nodes } from './schema';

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
const takenNameSchema = z.object({ candidate: z.string() });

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

type ChildRow = NodeRow & { readonly kindOrder: number; readonly nameKey: string; readonly sortValue: string; readonly childCount: number | null };

export function createNodeRepository(database: Database): NodeRepository {
	return {
		findOwnedFolder: (ownerId, folderId) => findOwnedFolder(database, ownerId, folderId),
		findOwnedFile: (ownerId, fileId) => findOwnedFile(database, ownerId, fileId),
		findOwnedTrashedFile: (ownerId, fileId) => findOwnedTrashedFile(database, ownerId, fileId),
		findOwnedNode: (ownerId, nodeId) => findOwnedNode(database, ownerId, nodeId),
		findOwnedNodes: (ownerId, nodeIds) => findOwnedNodes(database, ownerId, nodeIds),
		findTakenNames: (ownerId, folderId, names) => findTakenNames(database, ownerId, folderId, names),
		createFolder: (folder) => createFolder(database, folder),
		listChildren: (query) => listChildren(database, query),
		listAncestry: (ownerId, folderId) => listAncestry(database, ownerId, folderId),
		setStarred: (ownerId, nodeId, isStarred) => setStarred(database, ownerId, nodeId, isStarred),
		setManyStarred: (ownerId, nodeIds, isStarred) => setManyStarred(database, ownerId, nodeIds, isStarred),
		setFolderColor: (ownerId, folderId, color) => setFolderColor(database, ownerId, folderId, color),
		runExclusive,
	};

	function runExclusive<T>(ownerId: UserId, work: (transaction: NodeTransaction) => Promise<T>): Promise<T> {
		return database.transaction(async (transaction) => {
			// The owner's row is the lock: every move of this owner waits for the previous one.
			await lockOwner(transaction, ownerId);

			return work(bindTransaction(transaction, ownerId));
		});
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

// The same test as the unique index: pending uploads hold their name too, the trash does not. Case is
// folded by the database, as `name_key` is: JavaScript's lowercase differs for some letters ('İ', a
// final 'Σ'), and a name it folds otherwise would look free and then hit the index.
async function findTakenNames(executor: Executor, ownerId: UserId, folderId: NodeId, names: ReadonlyArray<string>): Promise<ReadonlySet<string>> {
	if (names.length === 0) {
		return new Set();
	}

	const isTakenThere = and(
		eq(nodes.parentId, folderId),
		reachableBy(ownerId),
		isOutsideTrash,
		isNull(nodes.replacesId),
		sql`${nodes.nameKey} = lower(candidate)`,
	);
	const result = await executor.execute(
		sql`select candidate from unnest(${sql.param([...names])}::text[]) as candidate where exists (select 1 from ${nodes} where ${isTakenThere})`,
	);

	return new Set(result.rows.map((row) => takenNameSchema.parse(row).candidate));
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
	const inDirection = query.order.direction === SORT_DIRECTION.asc ? asc : desc;
	const isAfterCursor = query.after === null ? undefined : comesAfter(query.order, query.after);
	const { text, type } = query.filter;
	const isFiltered = and(text === null ? undefined : nameContains(text), type === null ? undefined : itemTypeIs(type));
	const isListedChild = and(reachableBy(query.ownerId), eq(nodes.parentId, query.parentId), isVisible, isFiltered, isAfterCursor);
	const rows = await executor
		.select({
			...nodeColumns,
			kindOrder: nodes.kindOrder,
			nameKey: nodes.nameKey,
			sortValue: sql<string>`(${sortValue})::text`,
			childCount: childCountOf(),
		})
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

async function setManyStarred(
	database: Database,
	ownerId: UserId,
	nodeIds: ReadonlyArray<NodeId>,
	isStarred: boolean,
): Promise<ReadonlyArray<DriveNode> | null> {
	const starredAt = isStarred ? sql`coalesce(${nodes.starredAt}, now())` : null;
	// One statement, so all or none without a transaction: it changes the nodes only when every one
	// of them passes the test a single star applies.
	const starrable = database.$with('starrable').as(
		database
			.select({ id: nodes.id })
			.from(nodes)
			.where(and(inArray(nodes.id, [...nodeIds]), reachableBy(ownerId), isVisible, isNotNull(nodes.parentId))),
	);
	const isEveryNodeStarrable = sql`(select count(*) from ${starrable}) = ${nodeIds.length}`;
	const isStarrable = inArray(nodes.id, database.select({ id: starrable.id }).from(starrable));
	const rows = await database.with(starrable).update(nodes).set({ starredAt }).where(and(isStarrable, isEveryNodeStarrable)).returning(nodeColumns);

	if (rows.length !== nodeIds.length) {
		return null;
	}

	const changed = new Map(rows.map((row) => [row.id, toDriveNode(row)]));

	return nodeIds.flatMap((nodeId) => changed.get(nodeId) ?? []);
}

async function setFolderColor(executor: Executor, ownerId: UserId, folderId: NodeId, color: FolderColor | null): Promise<Folder | null> {
	const isOwnFolder = and(eq(nodes.id, folderId), reachableBy(ownerId), isOpenFolder, isNotNull(nodes.parentId));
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
	const operator = order.direction === SORT_DIRECTION.asc ? sql`>` : sql`<`;
	const value = CURSOR_VALUE_CASTS[order.field](sortKey.value);
	const isLaterInKind = sql`(${SORT_VALUES[order.field]}, ${nodes.nameKey}, ${nodes.id}) ${operator} (${value}, ${sortKey.nameKey}, ${sortKey.id}::uuid)`;

	return sql`(${nodes.kindOrder} > ${sortKey.kindOrder} or (${nodes.kindOrder} = ${sortKey.kindOrder} and ${isLaterInKind}))`;
}

// A folder's own items, counted for the page's rows only (a page at most), by the parent index. The
// outer row is named in full: inside the subquery a bare "id" would be the child's.
function childCountOf(): SQL<number | null> {
	const listed = sql.identifier('nodes');

	return sql<
		number | null
	>`case when ${listed}.kind = 'folder' then (select count(*)::int from nodes child where child.parent_id = ${listed}.id and ${visibleIn('child')}) end`;
}

function toChildEntry(row: ChildRow): ChildEntry {
	const node = toDriveNode(row);

	return { node, sortKey: { kindOrder: row.kindOrder, value: row.sortValue, nameKey: row.nameKey, id: node.id }, childCount: row.childCount };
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
