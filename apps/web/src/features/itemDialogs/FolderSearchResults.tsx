import { Folder } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { LocatedNode, NodeId } from '@archeion/shared';

import InlineStatus from '@/components/ui/feedback/InlineStatus';
import { ICON_SIZE, STATUS } from '@/constants/archeion';
import itemDialogsStyles from '@/features/itemDialogs/itemDialogs.module.css';
import { displayNameOf } from '@/features/items/folders';
import { cx } from '@/lib/cx';
import dialogsStyles from '@/styles/modules/dialogs.module.css';

import type { FolderSearch } from './folderPickerDialog/useFolderSearch';

type FolderSearchResultsProps = {
	readonly search: Exclude<FolderSearch, { status: 'idle' }>;
	readonly hiddenIds: ReadonlySet<string>;
	readonly onOpen: (folderId: NodeId) => void;
};

type FoundFolderProps = {
	readonly found: LocatedNode;
	readonly onOpen: (folderId: NodeId) => void;
};

// The folders found, each with the folder it is in; opening one shows it in the picker, to confirm
// or to go further down.
export default function FolderSearchResults({ search, hiddenIds, onOpen }: FolderSearchResultsProps): ReactElement {
	const { t } = useTranslation();

	if (search.status !== STATUS.ready) {
		return <InlineStatus state={search} />;
	}

	const folders = search.data.filter((found) => !hiddenIds.has(found.node.id));

	return (
		<>
			<p role="status" className="visually-hidden">
				{t('folders.moveDialog.searchResults', { count: folders.length })}
			</p>
			{folders.length === 0 && <p className="muted">{t('folders.moveDialog.noMatches')}</p>}
			{folders.length > 0 && (
				<ul className={dialogsStyles.dialogList}>
					{folders.map((found) => (
						<li key={found.node.id}>
							<FoundFolder found={found} onOpen={onOpen} />
						</li>
					))}
				</ul>
			)}
		</>
	);
}

function FoundFolder({ found, onOpen }: FoundFolderProps): ReactElement {
	const { t } = useTranslation();
	const where = displayNameOf(found.location, t);

	return (
		<button
			type="button"
			className={cx('button button-quiet', itemDialogsStyles.folderChoice, itemDialogsStyles.folderFound)}
			aria-label={t('folders.moveDialog.openFound', { name: found.node.name, location: where })}
			onClick={() => onOpen(found.node.id)}
		>
			<Folder size={ICON_SIZE.md} aria-hidden="true" />
			<span className={itemDialogsStyles.folderFoundName}>{found.node.name}</span>
			<span className={itemDialogsStyles.folderFoundWhere}>{where}</span>
		</button>
	);
}
