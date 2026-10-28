import type { FolderDto } from '@archeion/shared';

import type { Folder } from '../../domain/folders/folder';

// The owner stays out of the response: a client only ever sees its own folders.
export function toFolderDto(folder: Folder): FolderDto {
	return {
		id: folder.id,
		parentId: folder.parentId,
		name: folder.name,
		createdAt: folder.createdAt.toISOString(),
		updatedAt: folder.updatedAt.toISOString(),
	};
}
