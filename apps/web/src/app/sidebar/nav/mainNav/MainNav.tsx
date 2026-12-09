import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { STATUS } from '@/constants/archeion';
import { useCurrentUser } from '@/features/session/useCurrentUser/useCurrentUser';

import CollectionsNav from '../collectionsNav/CollectionsNav';
import MyFilesLink from '../MyFilesLink';
import { useNavDestinations } from '../navDestinations';
import { NavLinkItem, NavSection } from '../navSection/NavSection';
import { entriesShown } from '../navSections/navSections';
import { useCollapsedNavSections } from '../useCollapsedNavSections';
import styles from './MainNav.module.css';

export default function MainNav(): ReactElement | null {
	const { t } = useTranslation();
	const currentUser = useCurrentUser();
	const { pathname } = useLocation();
	const sections = useCollapsedNavSections();
	const destinations = useNavDestinations();

	if (currentUser.status !== STATUS.signedIn) {
		return null;
	}

	const { library, tools, apart } = destinations;
	const toolsFold = sections.foldOf('tools');
	const toolsShown = entriesShown(tools, toolsFold.isCollapsed, (entry) => entry.to === pathname);

	return (
		<nav aria-label={t('nav.label')} className={styles.mainNav}>
			<NavSection label={t('nav.sections.library')}>
				<MyFilesLink rootFolderId={currentUser.user.rootFolderId} />
				{library.map((entry) => (
					<NavLinkItem key={entry.to} entry={entry} isCurrent={entry.to === pathname} />
				))}
			</NavSection>
			<CollectionsNav pathname={pathname} fold={sections.foldOf('collections')} />
			<NavSection label={t('nav.sections.tools')} fold={toolsFold}>
				{toolsShown.map((entry) => (
					<NavLinkItem key={entry.to} entry={entry} isCurrent={entry.to === pathname} />
				))}
			</NavSection>
			<ul className={styles.navApart}>
				{apart.map((entry) => (
					<NavLinkItem key={entry.to} entry={entry} isCurrent={entry.to === pathname} />
				))}
			</ul>
		</nav>
	);
}
