import { and, eq } from 'drizzle-orm';

import type { NodeId, UserId } from '@archeion/shared';

import type { DriveNode, Folder, StoredFile } from '../../domain/nodes/node';
import { inTrash, isOpenFolder, isVisible, ownedBy, reachableBy } from './access';
import type { Executor } from './database';
import { isUniqueViolation } from './postgresErrors';
import { toDriveNode, toFolder, toStoredFile } from './rowMapping';
import { nodes } from './schema';

// The columns, lookups and name conflicts of the `nodes` table every repository reads it with.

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

// Whether the database refused a name a folder already holds.
export function isNameConflict(error: unknown): boolean {
	return isUniqueViolation(error, UNIQUE_NAME_CONSTRAINT);
}

export async function findOwnedFile(executor: Executor, ownerId: UserId, fileId: NodeId): Promise<StoredFile | null> {
	const isOwnReadyFile = and(eq(nodes.id, fileId), reachableBy(ownerId), eq(nodes.kind, 'file'), isVisible);
	const [row] = await executor.select(nodeColumns).from(nodes).where(isOwnReadyFile);

	return row === undefined ? null : toStoredFile(row);
}

// A file in the trash, for its owner's preview before restoring or deleting it for good.
export async function findOwnedTrashedFile(executor: Executor, ownerId: UserId, fileId: NodeId): Promise<StoredFile | null> {
	const isOwnTrashedFile = and(eq(nodes.id, fileId), ownedBy(ownerId), eq(nodes.kind, 'file'), eq(nodes.status, 'ready'), inTrash());
	const [row] = await executor.select(nodeColumns).from(nodes).where(isOwnTrashedFile);

	return row === undefined ? null : toStoredFile(row);
}

export async function findOwnedNode(executor: Executor, ownerId: UserId, nodeId: NodeId): Promise<DriveNode | null> {
	const isOwnVisibleNode = and(eq(nodes.id, nodeId), reachableBy(ownerId), isVisible);
	const [row] = await executor.select(nodeColumns).from(nodes).where(isOwnVisibleNode);

	return row === undefined ? null : toDriveNode(row);
}

export async function findOwnedFolder(executor: Executor, ownerId: UserId, folderId: NodeId): Promise<Folder | null> {
	const isOwnFolder = and(eq(nodes.id, folderId), reachableBy(ownerId), isOpenFolder);
	const [row] = await executor.select(nodeColumns).from(nodes).where(isOwnFolder);

	return row === undefined ? null : toFolder(row);
}
