import type { TFunction } from 'i18next';
import { Archive } from 'lucide-react';
import { useRef, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';

import { ROUTES } from '@/app/routes';
import ToastProvider from '@/components/toast/ToastProvider';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { assertUnreachable } from '@/lib/assertUnreachable';

import LanguageSwitcher from './LanguageSwitcher';
import MainNav from './MainNav';
import SessionMenu from './SessionMenu';
import StorageMeter from './StorageMeter';
import { useApiHealth, type ApiHealth } from './useApiHealth';
import { useFocusHeadingOnNavigation } from './useFocusHeadingOnNavigation';

const MAIN_CONTENT_ID = 'main-content';
const BRAND_ICON_SIZE = 17;

/**
 * Signed in, the drive sits beside a sidebar; anyone else (signing in, opening a shared link)
 * gets a plain bar above the page. Both are the same markup, laid out by `data-layout`.
 */
export default function AppLayout(): ReactElement {
	const { t } = useTranslation();
	const mainRef = useRef<HTMLElement>(null);
	const apiHealth = useApiHealth();
	const currentUser = useCurrentUser();
	const layout = currentUser.status === 'signedIn' ? 'app' : 'public';

	useFocusHeadingOnNavigation(mainRef);

	return (
		<ToastProvider>
			<a className="skip-link" href={`#${MAIN_CONTENT_ID}`}>
				{t('layout.skipToContent')}
			</a>
			<div className="shell" data-layout={layout}>
				<header className="sidebar">
					<Link className="brand" to={ROUTES.home}>
						<span className="brand-mark" aria-hidden="true">
							<Archive size={BRAND_ICON_SIZE} strokeWidth={2.25} />
						</span>
						<span className="brand-text">
							<span className="brand-name">{t('app.name')}</span>
							<span className="brand-sub">{t('app.tagline')}</span>
						</span>
					</Link>
					<MainNav />
					{layout === 'app' && <StorageMeter />}
					<div className="sidebar-foot">
						<p role="status" className="api-status" data-state={apiHealth.status}>
							{describeApiHealth(apiHealth, t)}
						</p>
						{/* Signed in, the language picker lives in the account menu instead. */}
						{layout === 'public' && <LanguageSwitcher />}
						<SessionMenu />
					</div>
				</header>
				{/* tabIndex -1: the skip link moves focus here without adding a Tab stop. */}
				<main id={MAIN_CONTENT_ID} ref={mainRef} tabIndex={-1} className="app-main">
					<Outlet />
				</main>
			</div>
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
