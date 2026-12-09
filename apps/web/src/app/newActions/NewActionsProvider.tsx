import { useEffect, useRef, useState, type ChangeEvent, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { NodeId } from '@archeion/shared';

import { useShortcut } from '@/components/shortcuts/useShortcut/useShortcut';
import { DIALOG, STATUS } from '@/constants/archeion';
import CreateFolderDialog from '@/features/itemDialogs/CreateFolderDialog';
import { useFolderPath } from '@/features/items/data/useFolderPath';
import { isRootFolder } from '@/features/items/folders';
import { NewActionsContext, type NewActions, type TextFileFormat } from '@/features/items/newActionsContext';
import type { RelativeFile } from '@/features/uploads/domain/folderUploadPlan/folderUploadPlan';
import { useUploads } from '@/features/uploads/uploadsContext';
import { useUploadEntries } from '@/features/uploads/useUploadEntries';

import { useRouteFolderId } from '../sidebar/useRouteFolderId';
import NewTextFileDialog from './NewTextFileDialog';

type NewActionsProviderProps = {
	readonly rootFolderId: NodeId;
	readonly children: ReactNode;
};

type OpenDialog = { readonly type: 'create' } | { readonly type: 'textFile'; readonly format: TextFileFormat };

const NEW_FOLDER_SHORTCUT = 'n';
const UPLOAD_SHORTCUT = 'u';

/**
 * Once for the whole app, so the sidebar's menu, the narrow screen's bar and the palette all reach the same actions,
 * into the folder open.
 */
export default function NewActionsProvider({ rootFolderId, children }: NewActionsProviderProps): ReactElement {
	const { t } = useTranslation();
	const { enqueue } = useUploads();
	const uploadEntries = useUploadEntries();
	const fileInputRef = useRef<HTMLInputElement>(null);
	const folderInputRef = useRef<HTMLInputElement>(null);
	const [openDialog, setOpenDialog] = useState<OpenDialog | null>(null);
	const targetId = useRouteFolderId() ?? rootFolderId;
	const targetPath = useFolderPath(targetId);
	const target = targetPath.status === STATUS.ready && !isRootFolder(targetPath.folder) ? targetPath.folder : null;
	const targetName = target === null ? t('folders.rootName') : target.name;
	const actions: NewActions = {
		targetName,
		parentId: target?.parentId ?? null,
		createFolder: () => setOpenDialog({ type: 'create' }),
		chooseFiles: () => fileInputRef.current?.click(),
		chooseFolder: () => folderInputRef.current?.click(),
		createTextFile: (format) => setOpenDialog({ type: 'textFile', format }),
	};

	// React has no prop for it: the picker of folders is an attribute only.
	useEffect(() => {
		folderInputRef.current?.setAttribute('webkitdirectory', '');
	}, []);

	useShortcut(NEW_FOLDER_SHORTCUT, actions.createFolder);
	useShortcut(UPLOAD_SHORTCUT, actions.chooseFiles);

	function handleFilesChosen(event: ChangeEvent<HTMLInputElement>): void {
		enqueue(Array.from(event.target.files ?? []), { folderId: targetId, folderName: targetName });
		// Cleared so that choosing the same file again still fires a change.
		event.target.value = '';
	}

	function handleFolderChosen(event: ChangeEvent<HTMLInputElement>): void {
		const files = Array.from(event.target.files ?? []).map(withRelativePath);

		uploadEntries(files, { folderId: targetId, folderName: targetName });
		event.target.value = '';
	}

	return (
		<NewActionsContext value={actions}>
			{children}
			<input
				ref={fileInputRef}
				type="file"
				multiple
				hidden
				aria-label={t('uploads.choose')}
				onChange={handleFilesChosen}
			/>
			<input
				ref={folderInputRef}
				type="file"
				multiple
				hidden
				aria-label={t('uploads.chooseFolder')}
				onChange={handleFolderChosen}
			/>
			{openDialog?.type === DIALOG.create && (
				<CreateFolderDialog parentId={targetId} onClose={() => setOpenDialog(null)} />
			)}
			{openDialog?.type === DIALOG.textFile && (
				<NewTextFileDialog parentId={targetId} format={openDialog.format} onClose={() => setOpenDialog(null)} />
			)}
		</NewActionsContext>
	);
}

// A file picked with its folder knows where it sat inside it: "Fotos/2024/praia.png".
function withRelativePath(file: File): RelativeFile<File> {
	return { file, relativePath: file.webkitRelativePath === '' ? file.name : file.webkitRelativePath };
}
