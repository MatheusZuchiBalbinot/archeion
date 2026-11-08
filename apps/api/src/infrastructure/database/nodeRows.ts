import { and, eq } from 'drizzle-orm';

import type { NodeId, UserId } from '@archeion/shared';

import { NameConflictError, NotFoundError } from '../../domain/errors';
import type { DriveNode, Folder, StoredFile } from '../../domain/nodes/node';
import { inTrash, isOpenFolder, isVisible, ownedBy, reachableBy } from './access';
import type { Executor } from './database';
import { isUniqueViolation } from './postgresErrors';
import { toDriveNode, toFolder, toStoredFile } from './rowMapping';
import { nodes } from './schema';

// The columns, lookups and errors of the `nodes` table every repository reads it with.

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
