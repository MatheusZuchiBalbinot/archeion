import { NODE_KIND, type FolderColor, type NodeId, type UserId } from '@archeion/shared';

import type { StorageKey } from './storageKey';

export type Folder = NodeFields & {
	readonly kind: 'folder';
	// Only the root folder has no parent; every user has exactly one.
	readonly parentId: NodeId | null;
	readonly color: FolderColor | null;
};

// A file whose content was checked. Uploads still pending are not nodes of the drive yet.
export type StoredFile = NodeFields & {
	readonly kind: 'file';
	readonly parentId: NodeId;
	readonly sizeBytes: number;
	readonly contentType: string;
	// Where the bytes live; never sent to a client.
	readonly storageKey: StorageKey;
};

export type DriveNode = Folder | StoredFile;

type NodeFields = {
	readonly id: NodeId;
	readonly ownerId: UserId;
	readonly name: string;
	readonly createdAt: Date;
	readonly updatedAt: Date;
	readonly starredAt: Date | null;
};

export function isRootFolder(node: DriveNode): boolean {
	return node.kind === NODE_KIND.folder && node.parentId === null;
}
