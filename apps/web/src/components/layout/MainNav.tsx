import { Clock, History, Images, Link2, ReceiptText, Sparkles, Star, Trash2, Wand2 } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { ROUTES } from '@/app/routes';
import { useCurrentUser } from '@/hooks/useCurrentUser';

import CollectionsNav from './CollectionsNav';
import FolderTree from './FolderTree';
import { NavLinkItem, NavSection, type NavEntry } from './NavSection';

/**
 * The views of the drive, in the order the known drives use: the library (the files with their
 * folders, and the ways back to them), the collections, what is shared, and, apart, the trash.
 */
export default function MainNav(): ReactElement | null {
	const { t } = useTranslation();
	const currentUser = useCurrentUser();
	const { pathname } = useLocation();

	if (currentUser.status !== 'signedIn') {
		return null;
	}

	const library: ReadonlyArray<NavEntry> = [
		{ to: ROUTES.recent, label: t('nav.recent'), icon: Clock },
		{ to: ROUTES.photos, label: t('nav.photos'), icon: Images },
		{ to: ROUTES.starred, label: t('nav.starred'), icon: Star },
		{ to: ROUTES.activity, label: t('nav.activity'), icon: History },
	];
	const shared: NavEntry = { to: ROUTES.shared, label: t('nav.shared'), icon: Link2 };
	const tools: ReadonlyArray<NavEntry> = [
		{ to: ROUTES.assistant, label: t('nav.assistant'), icon: Sparkles },
		{ to: ROUTES.rules, label: t('nav.rules'), icon: Wand2 },
		{ to: ROUTES.documents, label: t('nav.documents'), icon: ReceiptText },
	];
	const trash: NavEntry = { to: ROUTES.trash, label: t('nav.trash'), icon: Trash2 };

	return (
		<nav aria-label={t('nav.label')} className="main-nav">
			<NavSection label={t('nav.sections.library')}>
				<FolderTree rootFolderId={currentUser.user.rootFolderId} />
				{library.map((entry) => (
					<NavLinkItem key={entry.to} entry={entry} isCurrent={entry.to === pathname} />
				))}
			</NavSection>
			<CollectionsNav pathname={pathname} />
			<NavSection label={t('nav.sections.sharing')}>
				<NavLinkItem entry={shared} isCurrent={shared.to === pathname} />
			</NavSection>
			<NavSection label={t('nav.sections.tools')}>
				{tools.map((entry) => (
					<NavLinkItem key={entry.to} entry={entry} isCurrent={entry.to === pathname} />
				))}
			</NavSection>
			<ul className="nav-apart">
				<NavLinkItem entry={trash} isCurrent={trash.to === pathname} />
			</ul>
		</nav>
	);
}
