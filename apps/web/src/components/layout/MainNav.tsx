import { Clock, History, Images, Link2, Sparkles, Star, Trash2, Wand2, type LucideIcon } from 'lucide-react';
import { useId, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';

import { ROUTES } from '@/app/routes';
import { useCurrentUser } from '@/hooks/useCurrentUser';

import FolderTree from './FolderTree';

type NavEntry = {
	readonly to: string;
	readonly label: string;
	readonly icon: LucideIcon;
};

type NavSectionProps = {
	readonly label: string;
	readonly children: ReactNode;
};

type NavLinkItemProps = {
	readonly entry: NavEntry;
	readonly isCurrent: boolean;
};

const ICON_SIZE = 16;

/**
 * The views of the drive, in the order the known drives use: the library (the files with their
 * folders, and the ways back to them), what is shared, and, apart, the trash.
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

// A group of links under a small label that names it, for screen readers too.
function NavSection({ label, children }: NavSectionProps): ReactElement {
	const labelId = useId();

	return (
		<div className="nav-section">
			<p id={labelId} className="nav-section-label">
				{label}
			</p>
			<ul aria-labelledby={labelId}>{children}</ul>
		</div>
	);
}

function NavLinkItem({ entry, isCurrent }: NavLinkItemProps): ReactElement {
	return (
		<li>
			<Link to={entry.to} aria-current={isCurrent ? 'page' : undefined}>
				<entry.icon size={ICON_SIZE} aria-hidden="true" />
				{entry.label}
			</Link>
		</li>
	);
}
