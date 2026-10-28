import type { TFunction } from 'i18next';
import { useRef, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';

import { ROUTES } from '@/app/routes';
import ToastProvider from '@/components/toast/ToastProvider';
import { assertUnreachable } from '@/lib/assertUnreachable';

import LanguageSwitcher from './LanguageSwitcher';
import MainNav from './MainNav';
import SessionMenu from './SessionMenu';
import { useApiHealth, type ApiHealth } from './useApiHealth';
import { useFocusHeadingOnNavigation } from './useFocusHeadingOnNavigation';

const MAIN_CONTENT_ID = 'main-content';

export default function AppLayout(): ReactElement {
	const { t } = useTranslation();
	const mainRef = useRef<HTMLElement>(null);
	const apiHealth = useApiHealth();

	useFocusHeadingOnNavigation(mainRef);

	return (
		<ToastProvider>
			<a className="skip-link" href={`#${MAIN_CONTENT_ID}`}>
				{t('layout.skipToContent')}
			</a>
			<header className="app-header">
				<Link className="app-name" to={ROUTES.home}>
					{t('app.name')}
				</Link>
				<MainNav />
				<div className="header-controls">
					<SessionMenu />
					<LanguageSwitcher />
				</div>
			</header>
			{/* tabIndex -1: the skip link moves focus here without adding a Tab stop. */}
			<main id={MAIN_CONTENT_ID} ref={mainRef} tabIndex={-1} className="app-main">
				<Outlet />
			</main>
			<footer className="app-footer">
				<p role="status" className="muted">
					{describeApiHealth(apiHealth, t)}
				</p>
			</footer>
		</ToastProvider>
	);
}

function describeApiHealth(apiHealth: ApiHealth, t: TFunction): string {
	switch (apiHealth.status) {
		case 'loading':
			return t('layout.apiHealth.loading');
		case 'ready':
			return t('layout.apiHealth.ready', { version: apiHealth.version });
		case 'unavailable':
			return t('layout.apiHealth.unavailable');
		default:
			return assertUnreachable(apiHealth);
	}
}
