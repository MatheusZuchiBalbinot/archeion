import { Clock, FolderClosed, Link2, Star, Trash2, type LucideIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useMatch } from 'react-router';

import { ROUTES } from '@/app/routes';
import { useCurrentUser } from '@/hooks/useCurrentUser';

type NavEntry = {
	readonly to: string;
	readonly label: string;
	readonly icon: LucideIcon;
};

const ICON_SIZE = 17;

/**
 * The views of the drive, in the order the known drives use: the files, then the ways back to
 * them (recent, favorites, shared), then the trash.
 */
export default function MainNav(): ReactElement | null {
	const { t } = useTranslation();
	const currentUser = useCurrentUser();
	const { pathname } = useLocation();
	const isInFolder = useMatch(ROUTES.folder) !== null;

	if (currentUser.status !== 'signedIn') {
		return null;
	}

	const entries: ReadonlyArray<NavEntry> = [
		{ to: ROUTES.home, label: t('folders.rootName'), icon: FolderClosed },
		{ to: ROUTES.recent, label: t('nav.recent'), icon: Clock },
		{ to: ROUTES.starred, label: t('nav.starred'), icon: Star },
		{ to: ROUTES.shared, label: t('nav.shared'), icon: Link2 },
		{ to: ROUTES.trash, label: t('nav.trash'), icon: Trash2 },
	];

	// "page" on the view open now; "location" on My files while a folder inside it is open.
	function currentOf(entry: NavEntry): 'page' | 'location' | undefined {
		if (entry.to === pathname) {
			return 'page';
		}

		const isAncestorOfFolder = entry.to === ROUTES.home && isInFolder;

		return isAncestorOfFolder ? 'location' : undefined;
	}

	return (
		<nav aria-label={t('nav.label')} className="main-nav">
			<ul>
				{entries.map((entry) => (
					<li key={entry.to}>
						<Link to={entry.to} aria-current={currentOf(entry)}>
							<entry.icon size={ICON_SIZE} aria-hidden="true" />
							{entry.label}
						</Link>
					</li>
				))}
			</ul>
		</nav>
	);
}
