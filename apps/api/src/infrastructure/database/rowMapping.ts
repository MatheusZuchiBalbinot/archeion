import { nodeIdSchema, userIdSchema, type NodeId, type UserId } from '@archeion/shared';

import type { Folder } from '../../domain/folders/folder';

export type FolderRow = {
	id: string;
	ownerId: string;
	parentId: string | null;
	name: string;
	createdAt: Date;
	updatedAt: Date;
};

// Ids come back from Postgres as plain strings; parsing them is what gives them their brand.
export function toUserId(value: string): UserId {
	return userIdSchema.parse(value);
}

export function toNodeId(value: string): NodeId {
	return nodeIdSchema.parse(value);
}

export function toFolder(row: FolderRow): Folder {
	const parentId = row.parentId === null ? null : toNodeId(row.parentId);

	return { id: toNodeId(row.id), ownerId: toUserId(row.ownerId), parentId, name: row.name, createdAt: row.createdAt, updatedAt: row.updatedAt };
}
