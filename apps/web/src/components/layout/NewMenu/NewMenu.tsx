import { FolderPlus, FolderUp, Plus, Upload } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useMatch } from 'react-router';

import type { FolderDto, NodeName } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import NameDialog from '@/components/nodeDialogs/NameDialog/NameDialog';
import { useFolderMutations } from '@/components/nodes/useFolderMutations/useFolderMutations';
import { useFolderPath } from '@/components/nodes/useFolderPath/useFolderPath';
import { useShortcut } from '@/components/shortcuts/useShortcut/useShortcut';
import { useToast } from '@/components/toast/toastContext/toastContext';
import Menu, { type MenuItem } from '@/components/ui/Menu/Menu';
import { useUploads } from '@/components/uploads/uploadsContext/uploadsContext';
import { useUploadEntries } from '@/components/uploads/useUploadEntries/useUploadEntries';
import { ROUTES } from '@/constants/routes';
import { isRootFolder } from '@/domain/folders/folders';
import type { RelativeFile } from '@/domain/folders/folderUploadPlan';

type NewMenuProps = {
	readonly rootFolderId: string;
};

const ICON_SIZE = 16;
const NEW_FOLDER_SHORTCUT = 'n';

/**
 * "+ New", the one place to add things, as in the drives people know: a folder or files, into the
 * folder on screen, or into My files from any other page.
 */
export default function NewMenu({ rootFolderId }: NewMenuProps): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const { enqueue } = useUploads();
	const folderMutations = useFolderMutations();
	const uploadEntries = useUploadEntries();
	const fileInputRef = useRef<HTMLInputElement>(null);
	const folderInputRef = useRef<HTMLInputElement>(null);
	const [isCreating, setIsCreating] = useState(false);
	const folderMatch = useMatch(ROUTES.folder);
	const targetId = folderMatch?.params.folderId ?? rootFolderId;
	const targetPath = useFolderPath(targetId);
	const targetName = targetPath.status === 'ready' && !isRootFolder(targetPath.folder) ? targetPath.folder.name : t('folders.rootName');
	const items: ReadonlyArray<MenuItem> = [
		{ key: 'folder', label: t('folders.newFolder'), icon: FolderPlus, onSelect: () => setIsCreating(true) },
		// Still inside the click, so the browser lets the hidden input open its picker.
		{ key: 'files', label: t('uploads.choose'), icon: Upload, onSelect: () => fileInputRef.current?.click() },
		{ key: 'folderUpload', label: t('uploads.chooseFolder'), icon: FolderUp, onSelect: () => folderInputRef.current?.click() },
	];

	// React has no prop for it: the picker of folders is an attribute only.
	useEffect(() => {
		folderInputRef.current?.setAttribute('webkitdirectory', '');
	}, []);

	useShortcut(NEW_FOLDER_SHORTCUT, () => setIsCreating(true));
	useShortcut('u', () => fileInputRef.current?.click());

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

	async function handleCreate(name: NodeName): Promise<ApiResult<FolderDto>> {
		const result = await folderMutations.create({ parentId: targetId, name });

		if (result.ok) {
			setIsCreating(false);
			showToast({ tone: 'success', message: t('folders.toasts.created', { name: result.data.name }) });
		}

		return result;
	}

	return (
		<div className="new-menu">
			<Menu
				label={t('newMenu.label')}
				tooltip={t('newMenu.label')}
				triggerClassName="button button-icon new-trigger"
				trigger={<Plus size={ICON_SIZE} aria-hidden="true" />}
				placement="below-end"
				header={<p className="menu-header">{t('newMenu.target', { folder: targetName })}</p>}
				items={items}
			/>
			<input ref={fileInputRef} type="file" multiple hidden onChange={handleFilesChosen} />
			<input ref={folderInputRef} type="file" multiple hidden onChange={handleFolderChosen} />
			{isCreating && (
				<NameDialog
					title={t('folders.nameDialog.createTitle')}
					submitLabel={t('folders.nameDialog.submitCreate')}
					initialName=""
					onSubmit={handleCreate}
					onClose={() => setIsCreating(false)}
				/>
			)}
		</div>
	);
}

// A file picked with its folder knows where it sat inside it: "Fotos/2024/praia.png".
function withRelativePath(file: File): RelativeFile<File> {
	return { file, relativePath: file.webkitRelativePath === '' ? file.name : file.webkitRelativePath };
}
