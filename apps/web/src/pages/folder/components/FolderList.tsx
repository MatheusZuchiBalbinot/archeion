import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import type { FolderDto } from '@archeion/shared';

import { folderRoute } from '@/app/routes';

type FolderListProps = {
	readonly folders: ReadonlyArray<FolderDto>;
	readonly onRename: (folder: FolderDto) => void;
	readonly onMove: (folder: FolderDto) => void;
};

export default function FolderList({ folders, onRename, onMove }: FolderListProps): ReactElement {
	const { t } = useTranslation();

	return (
		<ul className="folder-list">
			{folders.map((folder) => (
				<li key={folder.id} className="folder-row">
					<Link to={folderRoute(folder.id)} className="folder-link">
						{folder.name}
					</Link>
					<div className="row-actions">
						{/* The accessible name keeps the visible word first and adds which folder it acts on. */}
						<button
							type="button"
							className="button button-quiet"
							aria-label={t('folders.renameLabel', { name: folder.name })}
							onClick={() => onRename(folder)}
						>
							{t('folders.rename')}
						</button>
						<button
							type="button"
							className="button button-quiet"
							aria-label={t('folders.moveLabel', { name: folder.name })}
							onClick={() => onMove(folder)}
						>
							{t('folders.move')}
						</button>
					</div>
				</li>
			))}
		</ul>
	);
}
