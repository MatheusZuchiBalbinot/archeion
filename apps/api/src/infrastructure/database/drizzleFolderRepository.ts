import { and, asc, eq, gt, lt, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';

import type { NodeId, UserId } from '@archeion/shared';

import type {
	FolderChanges,
	FolderEntry,
	FolderRepository,
	FolderSortKey,
	FolderTransaction,
	ListChildrenQuery,
	NewFolder,
} from '../../application/folders/folderRepository';
import { ItemLimitReachedError, NameConflictError } from '../../domain/errors';
import type { Folder } from '../../domain/folders/folder';
import type { Database } from './database';
import { isUniqueViolation } from './postgresErrors';
import { toFolder, type FolderRow } from './rowMapping';
import { nodes, users } from './schema';

type Executor = Pick<Database, 'select' | 'insert' | 'update' | 'execute'>;

const UNIQUE_NAME_CONSTRAINT = 'nodes_unique_name_in_parent';

const folderColumns = {
	id: nodes.id,
	ownerId: nodes.ownerId,
	parentId: nodes.parentId,
	name: nodes.name,
	createdAt: nodes.createdAt,
	updatedAt: nodes.updatedAt,
};

// Rows of the recursive queries, which Drizzle returns untyped and in snake_case.
const ancestryRowSchema = z.object({
	id: z.string(),
	owner_id: z.string(),
	parent_id: z.string().nullable(),
	name: z.string(),
	created_at: z.coerce.date(),
	updated_at: z.coerce.date(),
});

const existsRowSchema = z.object({ found: z.boolean() });

export function createFolderRepository(database: Database): FolderRepository {
	return {
		findOwned: (ownerId, folderId) => findOwnedFolder(database, ownerId, folderId),
		create: (folder) => createFolder(database, folder),
		listChildren: (query) => listChildren(database, query),
		listAncestry: (ownerId, folderId) => listAncestry(database, ownerId, folderId),
		runExclusive,
	};

	function runExclusive<T>(ownerId: UserId, work: (transaction: FolderTransaction) => Promise<T>): Promise<T> {
		return database.transaction(async (transaction) => {
			// The owner's row is the lock: every move of this owner waits for the previous one.
			await transaction.select({ id: users.id }).from(users).where(eq(users.id, ownerId)).for('update');

			return work(bindTransaction(transaction, ownerId));
		});
	}
}

function bindTransaction(executor: Executor, ownerId: UserId): FolderTransaction {
	return {
		findOwned: (folderId) => findOwnedFolder(executor, ownerId, folderId),
		isSelfOrDescendant: (candidateId, ancestorId) => isSelfOrDescendant(executor, candidateId, ancestorId),
		update: (folderId, changes) => updateFolder(executor, ownerId, folderId, changes),
	};
}

async function findOwnedFolder(executor: Executor, ownerId: UserId, folderId: NodeId): Promise<Folder | null> {
	const [row] = await executor
		.select(folderColumns)
		.from(nodes)
		.where(and(eq(nodes.id, folderId), eq(nodes.ownerId, ownerId)));

	return row === undefined ? null : toFolder(row);
}

async function createFolder(database: Database, folder: NewFolder): Promise<Folder> {
	const values = { ownerId: folder.ownerId, parentId: folder.parentId, kind: 'folder' as const, name: folder.name };

	try {
		return await database.transaction(async (transaction) => {
			await takeItemSlot(transaction, folder.ownerId, folder.itemLimit);

			const [row] = await transaction.insert(nodes).values(values).returning(folderColumns);

			if (row === undefined) {
				throw new Error('Inserting the folder returned no row');
			}

			return toFolder(row);
		});
	} catch (error) {
		throw translateNameConflict(error);
	}
}

// One statement checks and counts, so two creations at the last free slot cannot both pass.
// A failure later in the transaction (a name conflict) rolls the count back with it.
async function takeItemSlot(executor: Executor, ownerId: UserId, itemLimit: number): Promise<void> {
	const hasFreeSlot = and(eq(users.id, ownerId), lt(users.itemCount, itemLimit));
	const [owner] = await executor
		.update(users)
		.set({ itemCount: sql`${users.itemCount} + 1` })
		.where(hasFreeSlot)
		.returning({ id: users.id });

	if (owner === undefined) {
		throw new ItemLimitReachedError(`The owner already has ${itemLimit} items`);
	}
}

async function listChildren(executor: Executor, query: ListChildrenQuery): Promise<ReadonlyArray<FolderEntry>> {
	const isAfterCursor = query.after === null ? undefined : comesAfter(query.after);
	const isChild = and(eq(nodes.ownerId, query.ownerId), eq(nodes.parentId, query.parentId), isAfterCursor);
	const rows = await executor
		.select({ ...folderColumns, nameKey: nodes.nameKey })
		.from(nodes)
		.where(isChild)
		.orderBy(asc(nodes.nameKey), asc(nodes.id))
		.limit(query.limit);

	return rows.map(toFolderEntry);
}

async function listAncestry(executor: Executor, ownerId: UserId, folderId: NodeId): Promise<ReadonlyArray<Folder>> {
	const result = await executor.execute(sql`
		with recursive ancestry as (
			select id, owner_id, parent_id, name, created_at, updated_at, 0 as depth
			from nodes
			where id = ${folderId} and owner_id = ${ownerId}
			union all
			select parent.id, parent.owner_id, parent.parent_id, parent.name, parent.created_at, parent.updated_at, ancestry.depth + 1
			from nodes parent
			join ancestry on parent.id = ancestry.parent_id
		)
		select id, owner_id, parent_id, name, created_at, updated_at from ancestry order by depth desc
	`);

	return result.rows.map(parseAncestryRow);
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

async function updateFolder(executor: Executor, ownerId: UserId, folderId: NodeId, changes: FolderChanges): Promise<Folder> {
	const values = { name: changes.name, parentId: changes.parentId, updatedAt: sql`now()` };

	try {
		const [row] = await executor
			.update(nodes)
			.set(values)
			.where(and(eq(nodes.id, folderId), eq(nodes.ownerId, ownerId)))
			.returning(folderColumns);

		if (row === undefined) {
			throw new Error('Updating the folder returned no row');
		}

		return toFolder(row);
	} catch (error) {
		throw translateNameConflict(error);
	}
}

function translateNameConflict(error: unknown): unknown {
	if (isUniqueViolation(error, UNIQUE_NAME_CONSTRAINT)) {
		return new NameConflictError('A folder with this name already exists here', { cause: error });
	}

	return error;
}

// Keyset pagination: strictly after the last row of the previous page, in (name_key, id) order.
function comesAfter(sortKey: FolderSortKey): SQL | undefined {
	return or(gt(nodes.nameKey, sortKey.nameKey), and(eq(nodes.nameKey, sortKey.nameKey), gt(nodes.id, sortKey.id)));
}

function toFolderEntry(row: FolderRow & { nameKey: string }): FolderEntry {
	const folder = toFolder(row);

	return { folder, sortKey: { nameKey: row.nameKey, id: folder.id } };
}

function parseAncestryRow(row: unknown): Folder {
	const parsed = ancestryRowSchema.parse(row);
	const folderRow = {
		id: parsed.id,
		ownerId: parsed.owner_id,
		parentId: parsed.parent_id,
		name: parsed.name,
		createdAt: parsed.created_at,
		updatedAt: parsed.updated_at,
	};

	return toFolder(folderRow);
}
