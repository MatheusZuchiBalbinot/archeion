import { NODE_KIND, type FileDto, type FolderDto, type LocatedNode, type NodeDto } from '@archeion/shared';

import type { LocatedEntry } from '../../application/shared/located';
import type { DriveNode, Folder, StoredFile } from '../../domain/nodes/node';

// The owner and the storage key stay out of the responses: a client only sees its own nodes,
// and never learns where a file lives in storage.
export function toNodeDto(node: DriveNode): NodeDto {
	return node.kind === NODE_KIND.folder ? toFolderDto(node) : toFileDto(node);
}

export function toFolderDto(folder: Folder): FolderDto {
	return { kind: 'folder', ...commonFields(folder), color: folder.color };
}

export function toFileDto(file: StoredFile): FileDto {
	return { kind: 'file', ...commonFields(file), sizeBytes: file.sizeBytes, contentType: file.contentType };
}

export function toLocatedNodeDto(entry: LocatedEntry<unknown>): LocatedNode {
	return { node: toNodeDto(entry.node), location: entry.location, sharedUntil: entry.sharedUntil?.toISOString() ?? null };
}

function commonFields(node: DriveNode): Omit<FolderDto, 'kind' | 'color'> {
	return {
		id: node.id,
		parentId: node.parentId,
		name: node.name,
		createdAt: node.createdAt.toISOString(),
		updatedAt: node.updatedAt.toISOString(),
		isStarred: node.starredAt !== null,
	};
}
