import { useRef, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';

import { ROUTES } from '@/app/routes';

import LanguageSwitcher from './LanguageSwitcher';
import { useFocusHeadingOnNavigation } from './useFocusHeadingOnNavigation';

const MAIN_CONTENT_ID = 'main-content';

export default function AppLayout(): ReactElement {
	const { t } = useTranslation();
	const mainRef = useRef<HTMLElement>(null);

	useFocusHeadingOnNavigation(mainRef);

	return (
		<>
			<a className="skip-link" href={`#${MAIN_CONTENT_ID}`}>
				{t('layout.skipToContent')}
			</a>
			<header className="app-header">
				<Link className="app-name" to={ROUTES.home}>
					{t('app.name')}
				</Link>
				<LanguageSwitcher />
			</header>
			{/* tabIndex -1: the skip link moves focus here without adding a Tab stop. */}
			<main id={MAIN_CONTENT_ID} ref={mainRef} tabIndex={-1} className="app-main">
				<Outlet />
			</main>
		</>
	);
}
