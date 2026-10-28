import type { FileDto, FolderDto, NodeDto } from '@archeion/shared';

import type { DriveNode, Folder, StoredFile } from '../../domain/nodes/node';

// The owner and the storage key stay out of the responses: a client only sees its own nodes,
// and never learns where a file lives in storage.
export function toNodeDto(node: DriveNode): NodeDto {
	return node.kind === 'folder' ? toFolderDto(node) : toFileDto(node);
}

export function toFolderDto(folder: Folder): FolderDto {
	return { kind: 'folder', ...commonFields(folder) };
}

export function toFileDto(file: StoredFile): FileDto {
	return { kind: 'file', ...commonFields(file), sizeBytes: file.sizeBytes, contentType: file.contentType };
}

function commonFields(node: DriveNode): Omit<FolderDto, 'kind'> {
	return { id: node.id, parentId: node.parentId, name: node.name, createdAt: node.createdAt.toISOString(), updatedAt: node.updatedAt.toISOString() };
}
