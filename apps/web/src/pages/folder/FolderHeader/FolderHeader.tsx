import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import DetailsToggle from '@/components/details/DetailsToggle/DetailsToggle';
import GroupSelect from '@/components/viewMode/GroupSelect/GroupSelect';
import ViewModeToggle from '@/components/viewMode/ViewModeToggle/ViewModeToggle';

import FolderBreadcrumbs from '../FolderBreadcrumbs/FolderBreadcrumbs';
import FolderMoreActions from '../FolderMoreActions/FolderMoreActions';
import SortSelect from '../SortSelect/SortSelect';
import type { FolderPage } from '../useFolderPage/useFolderPage';

type FolderHeaderProps = {
	readonly page: FolderPage;
};

// The folder's title over its path (or its section, at the root), with how its items are shown.
export default function FolderHeader({ page }: FolderHeaderProps): ReactElement {
	const { t } = useTranslation();
	const { path, isRoot, title, details, openDialog } = page;
	const hasActions = path.status === 'ready' || path.status === 'loading';

	return (
		<div className="page-header">
			<div className="page-heading">
				{/* One line kept for the path, or the section at the root (where the path would only
				    repeat the heading), so the title stays put while the path arrives. */}
				<div className="page-kicker">
					{isRoot && <p className="page-eyebrow">{t('nav.sections.library')}</p>}
					{!isRoot && path.status === 'ready' && <FolderBreadcrumbs path={path.items} />}
				</div>
				{/* Always rendered, with a loading title at first, so focus can land on it right after navigating. */}
				<h1 tabIndex={-1} className="page-title">
					{title}
				</h1>
			</div>
			{hasActions && (
				<div className="page-actions">
					<SortSelect />
					<GroupSelect />
					<ViewModeToggle />
					<DetailsToggle details={details} />
					{path.status === 'ready' && (
						<FolderMoreActions
							onRequestFiles={() => openDialog({ type: 'requestFiles', folder: path.folder })}
							onRewind={() => openDialog({ type: 'rewind', folder: path.folder })}
						/>
					)}
				</div>
			)}
		</div>
	);
}
