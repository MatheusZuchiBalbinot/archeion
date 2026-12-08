import { sql, type SQL } from 'drizzle-orm';
import type { PgInsertValue } from 'drizzle-orm/pg-core';

import { folderColorSchema, NODE_KIND, type NodeId, type UserId } from '@archeion/shared';

import type { CopyableFile, CopyNodes, FolderTreeQuery, NamePlace, NewFolder, PlannedNodes } from '../../application/copies/copyPorts';
import { STATUS } from '../../constants/archeion';
import type { PlannedNode } from '../../domain/copies/folderCopyPlan';
import type { FolderTree, TreeNode } from '../../domain/copies/folderTree';
import type { Folder } from '../../domain/nodes/node';
import { chunksOf } from '../../lib/chunksOf';
import { ownedIn, visibleIn } from './access';
import type { Executor } from './database';
import { findNameHolder } from './nameHolders';
import { findOwnedFile, findOwnedFolder, nodeColumns, translateNameConflict } from './nodeRows';
import { firstRow, readyFileFieldsOf, toFolder, toNodeId } from './rowMapping';
import { nodes } from './schema';

// A node under the folder being copied, and how many levels down it is.
type DescendantRow = {
	readonly id: string;
	readonly parentId: string | null;
	readonly kind: 'folder' | 'file';
	readonly name: string;
	readonly color: string | null;
	readonly sizeBytes: number | null;
	readonly contentType: string | null;
	readonly storageKey: string | null;
	readonly depth: number;
};

type NodeValues = PgInsertValue<typeof nodes>;

// Rows per insert: a node takes about ten parameters, and a command holds at most 65,535.
const ROWS_PER_INSERT = 500;

export function createCopyNodes(executor: Executor): CopyNodes {
	return { findCopyableFile, readFolderTree, isNameTaken, insertFolder, insertNodes };

	function findCopyableFile(ownerId: UserId, fileId: NodeId): Promise<CopyableFile | null> {
		return findOwnedFile(executor, ownerId, fileId);
	}

	async function readFolderTree({ ownerId, folderId, maxItems }: FolderTreeQuery): Promise<FolderTree | null> {
		const source = await findOwnedFolder(executor, ownerId, folderId);

		if (source === null) {
			return null;
		}

		const rows = await readDescendants(executor, source, maxItems);

		return { source, descendants: rows.toSorted(byDepth).map(toTreeNode) };
	}

	async function isNameTaken(place: NamePlace, name: string): Promise<boolean> {
		return (await findNameHolder(executor, place, name)) !== null;
	}

	async function insertFolder({ ownerId, parentId, name, color }: NewFolder): Promise<Folder> {
		const values: NodeValues = { ownerId, parentId, kind: NODE_KIND.folder, name, color };
		const rows = await insertTranslated(executor.insert(nodes).values(values).returning(nodeColumns));

		return toFolder(firstRow(rows, 'Inserting the folder copy'));
	}

	async function insertNodes({ ownerId, nodes: planned, expiresInSeconds }: PlannedNodes): Promise<void> {
		const uploadExpiresAt = sql`now() + make_interval(secs => ${expiresInSeconds})`;
		const valuesOf = (node: PlannedNode): NodeValues => nodeValuesOf(node, ownerId, uploadExpiresAt);

		// In order: each chunk's parents are in it or in one before it.
		for (const chunk of chunksOf(planned.map(valuesOf), ROWS_PER_INSERT)) {
			await insertTranslated(executor.insert(nodes).values([...chunk]));
		}
	}
}

// What the folder shows under it, level by level: subfolders and ready files outside the trash. One
// row past the limit is enough to refuse the copy, and stops the reading there.
async function readDescendants(executor: Executor, source: Folder, maxItems: number): Promise<ReadonlyArray<DescendantRow>> {
	const result = await executor.execute<DescendantRow>(sql`
		with recursive tree as (
			select c.id, c.parent_id, c.kind, c.name, c.color, c.size_bytes, c.content_type, c.storage_key, 1 as depth
			from nodes c
			where c.parent_id = ${source.id} and ${ownedIn('c', source.ownerId)} and ${visibleIn('c')}
			union all
			select c.id, c.parent_id, c.kind, c.name, c.color, c.size_bytes, c.content_type, c.storage_key, tree.depth + 1
			from nodes c join tree on c.parent_id = tree.id
			where tree.kind = 'folder' and ${ownedIn('c', source.ownerId)} and ${visibleIn('c')}
		)
		select id, parent_id as "parentId", kind, name, color, size_bytes::float8 as "sizeBytes", content_type as "contentType",
			storage_key as "storageKey", depth
		from tree
		limit ${maxItems + 1}
	`);

	return result.rows;
}

function byDepth(first: DescendantRow, second: DescendantRow): number {
	return first.depth - second.depth;
}

function toTreeNode(row: DescendantRow): TreeNode {
	if (row.kind === NODE_KIND.file) {
		return { kind: NODE_KIND.file, id: toNodeId(row.id), name: row.name, ...readyFileFieldsOf(row) };
	}

	if (row.parentId === null) {
		throw new Error(`Folder ${row.id} lies under the copied folder without a parent`);
	}

	return {
		kind: NODE_KIND.folder,
		id: toNodeId(row.id),
		parentId: toNodeId(row.parentId),
		name: row.name,
		color: folderColorSchema.nullable().parse(row.color),
	};
}

// A file waits pending under its new key, released as an abandoned upload would be if never copied.
function nodeValuesOf(node: PlannedNode, ownerId: UserId, uploadExpiresAt: SQL): NodeValues {
	const { id, parentId, name } = node;

	if (node.kind === NODE_KIND.folder) {
		return { id, ownerId, parentId, kind: NODE_KIND.folder, name, color: node.color };
	}

	return {
		id,
		ownerId,
		parentId,
		kind: NODE_KIND.file,
		name,
		sizeBytes: node.sizeBytes,
		storageKey: node.storageKey,
		status: STATUS.pending,
		uploadExpiresAt,
	};
}

async function insertTranslated<T>(insert: Promise<T>): Promise<T> {
	try {
		return await insert;
	} catch (error) {
		throw translateNameConflict(error);
	}
}
