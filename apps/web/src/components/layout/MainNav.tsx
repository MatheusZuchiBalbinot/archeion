import { FolderClosed, Trash2 } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

import { ROUTES } from '@/app/routes';
import { useCurrentUser } from '@/hooks/useCurrentUser';

const ICON_SIZE = 17;

// NavLink marks the current page with aria-current="page" on its own.
export default function MainNav(): ReactElement | null {
	const { t } = useTranslation();
	const currentUser = useCurrentUser();

	if (currentUser.status !== 'signedIn') {
		return null;
	}

	return (
		<nav aria-label={t('nav.label')} className="main-nav">
			<ul>
				<li>
					<NavLink to={ROUTES.home} end>
						<FolderClosed size={ICON_SIZE} aria-hidden="true" />
						{t('folders.rootName')}
					</NavLink>
				</li>
				<li>
					<NavLink to={ROUTES.trash}>
						<Trash2 size={ICON_SIZE} aria-hidden="true" />
						{t('nav.trash')}
					</NavLink>
				</li>
			</ul>
		</nav>
	);
}
