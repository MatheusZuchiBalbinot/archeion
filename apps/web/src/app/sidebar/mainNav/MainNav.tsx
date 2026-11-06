import { Clock, HardDrive, History, Images, Link2, ReceiptText, Sparkles, Star, Trash2, Wand2 } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { ROUTES, STATUS } from '@/constants/archeion';
import { useCurrentUser } from '@/features/session/useCurrentUser';
import { useIsAssistantAvailable } from '@/features/session/useIsAssistantAvailable';

import CollectionsNav from '../collectionsNav/CollectionsNav';
import FolderTree from '../folderTree/FolderTree';
import { NavLinkItem, NavSection, type NavEntry } from '../navSection/NavSection';
import { entriesShown } from '../navSections/navSections';
import { useCollapsedNavSections } from '../useCollapsedNavSections';
import styles from './MainNav.module.css';

export default function MainNav(): ReactElement | null {
	const { t } = useTranslation();
	const currentUser = useCurrentUser();
	const isAssistantAvailable = useIsAssistantAvailable();
	const { pathname } = useLocation();
	const sections = useCollapsedNavSections();

	if (currentUser.status !== STATUS.signedIn) {
		return null;
	}

	const library: ReadonlyArray<NavEntry> = [
		{ to: ROUTES.recent, label: t('nav.recent'), icon: Clock },
		{ to: ROUTES.photos, label: t('nav.photos'), icon: Images },
		{ to: ROUTES.starred, label: t('nav.starred'), icon: Star },
		{ to: ROUTES.shared, label: t('nav.shared'), icon: Link2 },
		{ to: ROUTES.activity, label: t('nav.activity'), icon: History },
	];
	const assistantEntries: ReadonlyArray<NavEntry> = isAssistantAvailable ? [{ to: ROUTES.assistant, label: t('nav.assistant'), icon: Sparkles }] : [];
	const tools: ReadonlyArray<NavEntry> = [
		...assistantEntries,
		{ to: ROUTES.rules, label: t('nav.rules'), icon: Wand2 },
		{ to: ROUTES.documents, label: t('nav.documents'), icon: ReceiptText },
	];
	// Apart from the views of the files: what is gone, and what the files take.
	const apart: ReadonlyArray<NavEntry> = [
		{ to: ROUTES.trash, label: t('nav.trash'), icon: Trash2 },
		{ to: ROUTES.storage, label: t('nav.storage'), icon: HardDrive },
	];
	const toolsFold = sections.foldOf('tools');
	const toolsShown = entriesShown(tools, toolsFold.isCollapsed, (entry) => entry.to === pathname);

	return (
		<nav aria-label={t('nav.label')} className={styles.mainNav}>
			<NavSection label={t('nav.sections.library')}>
				<FolderTree rootFolderId={currentUser.user.rootFolderId} />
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
