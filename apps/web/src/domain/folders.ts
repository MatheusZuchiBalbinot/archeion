import type { FolderDto } from '@archeion/shared';

/**
 * The root folder comes from the API without a parent and with an empty name; the web shows it
 * under its own label ("Meus arquivos").
 */
export function isRootFolder(folder: FolderDto): boolean {
	return folder.parentId === null;
}
