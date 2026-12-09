import { useQuery } from '@tanstack/react-query';
import { LibraryBig, Plus } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import type { CollectionDto } from '@archeion/shared';

import { collectionsQuery } from '@/api/drive/collectionsApi';
import IconButton from '@/components/ui/IconButton';
import { collectionRoute } from '@/constants/archeion';
import CollectionNameDialog from '@/features/itemDialogs/CollectionNameDialog';

import { NavLinkItem, NavSection } from '../navSection/NavSection';
import { entriesShown, NAV_COLLECTIONS_SHOWN, shelfOf } from '../navSections/navSections';
import type { NavSectionFold } from '../useCollapsedNavSections';
import styles from './CollectionsNav.module.css';

type CollectionsNavProps = {
	readonly pathname: string;
	readonly fold: NavSectionFold;
};

export default function CollectionsNav({ pathname, fold }: CollectionsNavProps): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const [isCreating, setIsCreating] = useState(false);
	const { data } = useQuery(collectionsQuery);
	const collections = data?.ok === true ? data.data.items : [];
	const [isShowingAll, setIsShowingAll] = useState(false);
	const currentId = collections.find((collection) => collectionRoute(collection.id) === pathname)?.id ?? null;
	const keptIds = new Set(currentId === null ? [] : [currentId]);
	const shelf = { entries: collections, limit: NAV_COLLECTIONS_SHOWN, keptIds, isShowingAll };
	const opened = shelfOf(shelf);
	const shown = entriesShown(opened, fold.isCollapsed, (collection) => collection.id === currentId);
	const hasMore = !fold.isCollapsed && collections.length > NAV_COLLECTIONS_SHOWN;
	// Only once the list arrived empty: while it loads the section stays quiet.
	const isEmpty = data?.ok === true && collections.length === 0 && !fold.isCollapsed;
	const newButton = <IconButton label={t('collections.new')} icon={Plus} onClick={() => setIsCreating(true)} />;

	function openCreated(collection: CollectionDto): void {
		setIsCreating(false);
		void navigate(collectionRoute(collection.id));
	}

	return (
		<>
			<NavSection label={t('collections.navSection')} action={newButton} fold={fold}>
				{isEmpty && <li className={styles.navEmpty}>{t('collections.navEmpty')}</li>}
				{shown.map((collection) => {
					const entry = { to: collectionRoute(collection.id), label: collection.name, icon: LibraryBig };

					return <NavLinkItem key={collection.id} entry={entry} isCurrent={entry.to === pathname} />;
				})}
				{hasMore && (
					<li>
						<button
							type="button"
							className={styles.navMore}
							aria-expanded={isShowingAll}
							onClick={() => setIsShowingAll(!isShowingAll)}
						>
							{isShowingAll ? t('collections.showFewer') : t('collections.showAll', { count: collections.length })}
						</button>
					</li>
				)}
			</NavSection>
			{isCreating && (
				<CollectionNameDialog mode={{ type: 'create' }} onDone={openCreated} onClose={() => setIsCreating(false)} />
			)}
		</>
	);
}
