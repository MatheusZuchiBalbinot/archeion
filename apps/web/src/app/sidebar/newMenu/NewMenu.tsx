import { FolderPlus, FolderUp, Plus, Upload } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { NodeId } from '@archeion/shared';

import { useShortcut } from '@/components/shortcuts/useShortcut/useShortcut';
import Menu, { type MenuItem } from '@/components/ui/overlays/menu/Menu';
import { ICON_SIZE, STATUS } from '@/constants/archeion';
import CreateFolderDialog from '@/features/itemDialogs/CreateFolderDialog';
import { useFolderPath } from '@/features/items/data/useFolderPath';
import { isRootFolder } from '@/features/items/folders';
import type { RelativeFile } from '@/features/uploads/domain/folderUploadPlan/folderUploadPlan';
import { useUploads } from '@/features/uploads/uploadsContext';
import { maxFileSizeOf } from '@/features/uploads/uploadTexts';
import { useUploadEntries } from '@/features/uploads/useUploadEntries';
import { cx } from '@/lib/cx';
import { localeOf } from '@/lib/locale';
import menuHeaderStyles from '@/styles/modules/menuHeader.module.css';

import { useRouteFolderId } from '../useRouteFolderId';
import styles from './NewMenu.module.css';

type NewMenuProps = {
	readonly rootFolderId: NodeId;
};

const NEW_FOLDER_SHORTCUT = 'n';

export default function NewMenu({ rootFolderId }: NewMenuProps): ReactElement {
	const { t, i18n } = useTranslation();
	const { enqueue } = useUploads();
	const uploadEntries = useUploadEntries();
	const fileInputRef = useRef<HTMLInputElement>(null);
	const folderInputRef = useRef<HTMLInputElement>(null);
	const [isCreating, setIsCreating] = useState(false);
	const targetId = useRouteFolderId() ?? rootFolderId;
	const targetPath = useFolderPath(targetId);
	const targetName = targetPath.status === STATUS.ready && !isRootFolder(targetPath.folder) ? targetPath.folder.name : t('folders.rootName');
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

	return (
		<div className={styles.newMenu}>
			<Menu
				label={t('newMenu.label')}
				tooltip={t('newMenu.label')}
				triggerClassName={cx('button button-icon', styles.newTrigger)}
				trigger={<Plus size={ICON_SIZE.md} aria-hidden="true" />}
				placement="below-end"
				header={<p className={menuHeaderStyles.menuHeader}>{t('newMenu.target', { folder: targetName, maxSize: maxFileSizeOf(localeOf(i18n)) })}</p>}
				items={items}
			/>
			<input ref={fileInputRef} type="file" multiple hidden aria-label={t('uploads.choose')} onChange={handleFilesChosen} />
			<input ref={folderInputRef} type="file" multiple hidden aria-label={t('uploads.chooseFolder')} onChange={handleFolderChosen} />
			{isCreating && <CreateFolderDialog parentId={targetId} onClose={() => setIsCreating(false)} />}
		</div>
	);
}

// A file picked with its folder knows where it sat inside it: "Fotos/2024/praia.png".
function withRelativePath(file: File): RelativeFile<File> {
	return { file, relativePath: file.webkitRelativePath === '' ? file.name : file.webkitRelativePath };
}
