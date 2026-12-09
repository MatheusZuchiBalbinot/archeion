import { folderColorSchema, NODE_KIND, nodeIdSchema, userIdSchema, type NodeId, type UserId } from '@archeion/shared';

import type { DriveNode, Folder, StoredFile } from '../../domain/nodes/node';
import { storageKeySchema } from '../../domain/nodes/storageKey';

export type NodeRow = {
	readonly id: string;
	readonly ownerId: string;
	readonly parentId: string | null;
	readonly kind: 'folder' | 'file';
	readonly name: string;
	readonly sizeBytes: number | null;
	readonly contentType: string | null;
	readonly storageKey: string | null;
	readonly createdAt: Date;
	readonly updatedAt: Date;
	readonly starredAt: Date | null;
	readonly color: string | null;
};

type FileFieldsRow = Pick<NodeRow, 'id' | 'parentId' | 'sizeBytes' | 'contentType' | 'storageKey'>;

type ReadyFileFields = Pick<StoredFile, 'parentId' | 'sizeBytes' | 'contentType' | 'storageKey'>;

// Ids come back from Postgres as plain strings; parsing them is what gives them their brand.
export function toUserId(value: string): UserId {
	return userIdSchema.parse(value);
}

export function toNodeId(value: string): NodeId {
	return nodeIdSchema.parse(value);
}

/**
 * A folder or a ready file. Only call it on rows the query already limited to those two: a
 * pending upload lacks its content type and fails here.
 */
export function toDriveNode(row: NodeRow): DriveNode {
	return row.kind === NODE_KIND.folder ? toFolder(row) : toStoredFile(row);
}

export function toFolder(row: NodeRow): Folder {
	if (row.kind !== NODE_KIND.folder) {
		throw new Error(`Node ${row.id} is not a folder`);
	}

	const parentId = row.parentId === null ? null : toNodeId(row.parentId);

	return {
		kind: 'folder',
		id: toNodeId(row.id),
		ownerId: toUserId(row.ownerId),
		parentId,
		name: row.name,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
		starredAt: row.starredAt,
		color: folderColorSchema.nullable().parse(row.color),
	};
}

export function toStoredFile(row: NodeRow): StoredFile {
	if (row.kind !== NODE_KIND.file) {
		throw new Error(`Node ${row.id} is not a file`);
	}

	const fields = {
		id: toNodeId(row.id),
		ownerId: toUserId(row.ownerId),
		name: row.name,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
		starredAt: row.starredAt,
	};

	return { ...fields, kind: 'file', ...readyFileFieldsOf(row) };
}

/**
 * What every ready file has: the database holds it (`nodes_file_fields`, `nodes_ready_file_has_type`),
 * so a row without it is a query that read something else.
 */
export function readyFileFieldsOf(row: FileFieldsRow): ReadyFileFields {
	const { parentId, sizeBytes, contentType, storageKey } = row;
	const isReadyFile = parentId !== null && sizeBytes !== null && contentType !== null && storageKey !== null;

	if (!isReadyFile) {
		throw new Error(`Node ${row.id} is not a ready file`);
	}

	return { parentId: toNodeId(parentId), sizeBytes, contentType, storageKey: storageKeySchema.parse(storageKey) };
}

/**
 * The row of a statement that always yields one: the `returning` of an insert or of an update that cannot miss, an
 * aggregate without `group by`.
 */
export function firstRow<T>(rows: ReadonlyArray<T>, statement: string): T {
	const [row] = rows;

	if (row === undefined) {
		throw new Error(`${statement} returned no row`);
	}

	return row;
}
