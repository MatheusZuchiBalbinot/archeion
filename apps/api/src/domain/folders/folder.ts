import type { NodeId, UserId } from '@archeion/shared';

export type Folder = {
	readonly id: NodeId;
	readonly ownerId: UserId;
	// Only the root folder has no parent; every user has exactly one.
	readonly parentId: NodeId | null;
	readonly name: string;
	readonly createdAt: Date;
	readonly updatedAt: Date;
};

export function isRootFolder(folder: Folder): boolean {
	return folder.parentId === null;
}
