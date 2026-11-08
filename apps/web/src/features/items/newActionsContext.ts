import type { TFunction } from 'i18next';
import { FilePen, FileText, FolderPlus, FolderUp, Upload } from 'lucide-react';
import { createContext, useContext } from 'react';

import type { MenuItem } from '@/components/ui/overlays/menu/Menu';
import { TEXT_FILE_FORMAT } from '@/constants/archeion';

export type TextFileFormat = (typeof TEXT_FILE_FORMAT)[keyof typeof TEXT_FILE_FORMAT];

// What "New" does, wherever it is offered: the sidebar's menu, the narrow screen's bar, the palette,
// the open folder's menu.
export type NewActions = {
	// Where they act: the folder open, or My files.
	readonly targetName: string;
	// The folder above the one open, or null at the root.
	readonly parentId: string | null;
	readonly createFolder: () => void;
	// Opens the browser's picker; only from inside a click or a key press.
	readonly chooseFiles: () => void;
	readonly chooseFolder: () => void;
	readonly createTextFile: (format: TextFileFormat) => void;
};

export const NewActionsContext = createContext<NewActions | null>(null);

/**
 * The actions of "New", given by `NewActionsProvider` to the signed-in app; null signed out.
 */
export function useNewActions(): NewActions | null {
	return useContext(NewActionsContext);
}

// The entries of "New", the same in every menu that offers them.
export function newActionItems(actions: NewActions, t: TFunction): ReadonlyArray<MenuItem> {
	return [
		{ key: 'folder', label: t('folders.newFolder'), icon: FolderPlus, onSelect: actions.createFolder },
		// Still inside the click, so the browser lets the hidden input open its picker.
		{ key: 'files', label: t('uploads.choose'), icon: Upload, onSelect: actions.chooseFiles },
		{ key: 'folderUpload', label: t('uploads.chooseFolder'), icon: FolderUp, onSelect: actions.chooseFolder },
		{ key: 'textFile', label: t('newText.title.txt'), icon: FileText, onSelect: () => actions.createTextFile(TEXT_FILE_FORMAT.text) },
		{ key: 'markdownFile', label: t('newText.title.md'), icon: FilePen, onSelect: () => actions.createTextFile(TEXT_FILE_FORMAT.markdown) },
	];
}
