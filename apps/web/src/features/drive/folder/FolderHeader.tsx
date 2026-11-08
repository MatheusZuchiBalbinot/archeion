import type { ReactElement, RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import type { MenuHandle } from '@/components/ui/overlays/menu/Menu';
import PageHeader from '@/components/ui/pageHeader/PageHeader';
import { SELECTION_STATE, STATUS } from '@/constants/archeion';
import DetailsToggle from '@/features/details/DetailsToggle';
import GroupSelect from '@/features/viewMode/GroupSelect';
import ViewModeToggle from '@/features/viewMode/ViewModeToggle';

import type { FolderPage } from './useFolderPage/useFolderPage';
import FolderBreadcrumbs from './FolderBreadcrumbs';
import FolderMoreActions from './FolderMoreActions';
import SortSelect from './SortSelect';

type FolderHeaderProps = {
	readonly page: FolderPage;
	readonly menuRef: RefObject<MenuHandle | null>;
};

// The folder's title over its path (or its section, at the root), with how its items are shown.
export default function FolderHeader({ page, menuRef }: FolderHeaderProps): ReactElement {
	const { t } = useTranslation();
	const { path, isRoot, title, details } = page;
	const hasActions = path.status === STATUS.ready || path.status === STATUS.loading;
	const hasItems = page.listing.status === STATUS.ready && page.listing.nodes.length > 0;
	const canSelectAll = hasItems && page.selection.allState !== SELECTION_STATE.all;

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
							<FolderMoreActions ref={menuRef} folder={path.folder} isRoot={isRoot} onSelectAll={canSelectAll ? page.selection.onSelectAll : null} />
						)}
					</>
				) : null
			}
		/>
	);
}
