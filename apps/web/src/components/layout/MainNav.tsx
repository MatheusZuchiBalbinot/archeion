import { Clock, Link2, Star, Trash2, type LucideIcon } from 'lucide-react';
import type { ReactElement } from 'react';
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

type NavLinkItemProps = {
	readonly entry: NavEntry;
	readonly isCurrent: boolean;
};

const ICON_SIZE = 17;

/**
 * The views of the drive, in the order the known drives use: the files (with their folders), the
 * ways back to them (recent, favorites, shared), and, apart, the trash.
 */
export default function MainNav(): ReactElement | null {
	const { t } = useTranslation();
	const currentUser = useCurrentUser();
	const { pathname } = useLocation();

	if (currentUser.status !== 'signedIn') {
		return null;
	}

	const views: ReadonlyArray<NavEntry> = [
		{ to: ROUTES.recent, label: t('nav.recent'), icon: Clock },
		{ to: ROUTES.starred, label: t('nav.starred'), icon: Star },
		{ to: ROUTES.shared, label: t('nav.shared'), icon: Link2 },
	];
	const trash: NavEntry = { to: ROUTES.trash, label: t('nav.trash'), icon: Trash2 };

	return (
		<nav aria-label={t('nav.label')} className="main-nav">
			<ul>
				<FolderTree rootFolderId={currentUser.user.rootFolderId} />
				{views.map((entry) => (
					<NavLinkItem key={entry.to} entry={entry} isCurrent={entry.to === pathname} />
				))}
			</ul>
			<ul className="nav-apart">
				<NavLinkItem entry={trash} isCurrent={trash.to === pathname} />
			</ul>
		</nav>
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
