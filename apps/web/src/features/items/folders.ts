import type { TFunction } from 'i18next';

import type { FolderDto, NodeDto, NodeLocation } from '@archeion/shared';

/**
 * The root folder comes from the API without a parent and with an empty name; the web shows it
 * under its own label ("Meus arquivos").
 */
export function isRootFolder(folder: FolderDto): boolean {
	return folder.parentId === null;
}

/**
 * The name a folder or a location is shown with: the root's label for the root, its own otherwise.
 * The one place that decides it, whatever the item looks like on its way here.
 */
export function displayNameOf(place: NodeLocation | NodeDto, t: TFunction): string {
	const isRoot = 'isRoot' in place ? place.isRoot : place.parentId === null;

	return isRoot ? t('folders.rootName') : place.name;
}

// A folder as the place where items sit.
export function locationOfFolder(folder: FolderDto): NodeLocation {
	return { id: folder.id, name: folder.name, isRoot: isRootFolder(folder) };
}
