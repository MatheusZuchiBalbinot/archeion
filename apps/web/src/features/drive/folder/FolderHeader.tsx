import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import PageHeader from '@/components/ui/pageHeader/PageHeader';
import { STATUS } from '@/constants/archeion';
import DetailsToggle from '@/features/details/DetailsToggle';
import GroupSelect from '@/features/viewMode/GroupSelect';
import ViewModeToggle from '@/features/viewMode/ViewModeToggle';

import type { FolderPage } from './useFolderPage/useFolderPage';
import FolderBreadcrumbs from './FolderBreadcrumbs';
import FolderMoreActions from './FolderMoreActions';
import SortSelect from './SortSelect';

type FolderHeaderProps = {
	readonly page: FolderPage;
};

// The folder's title over its path (or its section, at the root), with how its items are shown.
export default function FolderHeader({ page }: FolderHeaderProps): ReactElement {
	const { t } = useTranslation();
	const { path, isRoot, title, details, openDialog } = page;
	const hasActions = path.status === STATUS.ready || path.status === STATUS.loading;

	// One line kept for the path, or the section at the root (where the path would only repeat the
	// heading), so the title stays put while the path arrives.
	return (
		<PageHeader
			kicker={
				<>
					{isRoot && <p className="page-eyebrow">{t('nav.sections.library')}</p>}
					{!isRoot && path.status === STATUS.ready && <FolderBreadcrumbs path={path.items} />}
				</>
			}
			title={title}
			actions={
				hasActions ? (
					<>
						<SortSelect />
						<GroupSelect />
						<ViewModeToggle />
						<DetailsToggle details={details} />
						{path.status === STATUS.ready && (
							<FolderMoreActions
								onRequestFiles={() => openDialog({ type: 'requestFiles', folder: path.folder })}
								onRewind={() => openDialog({ type: 'rewind', folder: path.folder })}
								onShareAsAlbum={isRoot ? null : () => openDialog({ type: 'shareAsAlbum', folder: path.folder })}
							/>
						)}
					</>
				) : null
			}
		/>
	);
}
