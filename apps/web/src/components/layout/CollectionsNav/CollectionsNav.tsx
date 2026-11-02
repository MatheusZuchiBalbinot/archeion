import { useQuery } from '@tanstack/react-query';
import { LibraryBig, Plus } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import type { CollectionDto } from '@archeion/shared';

import { listCollections } from '@/api/collectionsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import CollectionNameDialog from '@/components/nodeDialogs/CollectionNameDialog/CollectionNameDialog';
import IconButton from '@/components/ui/IconButton/IconButton';
import { collectionRoute } from '@/constants/routes';
import { entriesShown, NAV_COLLECTIONS_SHOWN, shelfOf } from '@/domain/layout/navSections';

import { NavLinkItem, NavSection } from '../NavSection/NavSection';
import type { NavSectionFold } from '../useCollapsedNavSections/useCollapsedNavSections';

type CollectionsNavProps = {
	readonly pathname: string;
	readonly fold: NavSectionFold;
};

/**
 * The owner's collections in the sidebar, by name, the first few and the open one, with a button
 * for the rest and the one that makes a new collection and then opens it.
 */
export default function CollectionsNav({ pathname, fold }: CollectionsNavProps): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const [isCreating, setIsCreating] = useState(false);
	const { data } = useQuery({ queryKey: QUERY_KEYS.collections, queryFn: listCollections });
	const collections = data?.ok === true ? data.data.items : [];
	const [isShowingAll, setIsShowingAll] = useState(false);
	const currentId = collections.find((collection) => collectionRoute(collection.id) === pathname)?.id ?? null;
	const keptIds = new Set(currentId === null ? [] : [currentId]);
	const shelf = { entries: collections, limit: NAV_COLLECTIONS_SHOWN, keptIds, isShowingAll };
	const opened = shelfOf(shelf);
	const shown = entriesShown(opened, fold.isCollapsed, (collection) => collection.id === currentId);
	const hasMore = !fold.isCollapsed && collections.length > NAV_COLLECTIONS_SHOWN;
	const newButton = <IconButton label={t('collections.new')} icon={Plus} onClick={() => setIsCreating(true)} />;

	function openCreated(collection: CollectionDto): void {
		setIsCreating(false);
		void navigate(collectionRoute(collection.id));
	}

	return (
		<>
			<NavSection label={t('collections.navSection')} action={newButton} fold={fold}>
				{shown.map((collection) => {
					const entry = { to: collectionRoute(collection.id), label: collection.name, icon: LibraryBig };

					return <NavLinkItem key={collection.id} entry={entry} isCurrent={entry.to === pathname} />;
				})}
				{hasMore && (
					<li>
						<button type="button" className="nav-more" aria-expanded={isShowingAll} onClick={() => setIsShowingAll(!isShowingAll)}>
							{isShowingAll ? t('collections.showFewer') : t('collections.showAll', { count: collections.length })}
						</button>
					</li>
				)}
			</NavSection>
			{isCreating && <CollectionNameDialog mode={{ type: 'create' }} onDone={openCreated} onClose={() => setIsCreating(false)} />}
		</>
	);
}
