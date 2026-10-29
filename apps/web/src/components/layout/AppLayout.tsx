import type { TFunction } from 'i18next';
import { Archive } from 'lucide-react';
import { useRef, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useMatch } from 'react-router';

import { ROUTES } from '@/app/routes';
import ToastProvider from '@/components/toast/ToastProvider';
import UploadsProvider from '@/components/uploads/UploadsProvider';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { assertUnreachable } from '@/lib/assertUnreachable';

import LanguageSwitcher from './LanguageSwitcher';
import MainNav from './MainNav';
import NewMenu from './NewMenu';
import SearchForm from './SearchForm';
import SessionMenu from './SessionMenu';
import StorageMeter from './StorageMeter';
import { useApiHealth, type ApiHealth } from './useApiHealth';
import { useFocusHeadingOnNavigation } from './useFocusHeadingOnNavigation';
import ViewModeProvider from './ViewModeProvider';

const MAIN_CONTENT_ID = 'main-content';
const BRAND_ICON_SIZE = 17;

/**
 * Signed in, the drive sits beside a sidebar (New, the views, the space used) under a search bar;
 * anyone else (signing in, opening a shared link) gets a plain bar above the page. Both are the
 * same markup, laid out by `data-layout`.
 */
export default function AppLayout(): ReactElement {
	const { t } = useTranslation();
	const mainRef = useRef<HTMLElement>(null);
	const apiHealth = useApiHealth();
	const currentUser = useCurrentUser();
	const user = currentUser.status === 'signedIn' ? currentUser.user : null;
	// Leaving the results empties the search field; arriving there fills it from the address.
	const searchFormKey = useMatch(ROUTES.search) === null ? 'elsewhere' : 'results';

	useFocusHeadingOnNavigation(mainRef);

	const shell = (
		<div className="shell" data-layout={user === null ? 'public' : 'app'}>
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
				<div className="sidebar-nav">
					{user !== null && <NewMenu rootFolderId={user.rootFolderId} />}
					<MainNav />
				</div>
				{user !== null && <StorageMeter />}
				<div className="sidebar-foot">
					<p role="status" className="api-status" data-state={apiHealth.status}>
						{describeApiHealth(apiHealth, t)}
					</p>
					{/* Signed in, the language picker lives in the account menu instead. */}
					{user === null && <LanguageSwitcher />}
					<SessionMenu />
				</div>
			</header>
			<div className="main-column">
				{user !== null && (
					<div className="topbar">
						<SearchForm key={searchFormKey} />
					</div>
				)}
				{/* tabIndex -1: the skip link moves focus here without adding a Tab stop. */}
				<main id={MAIN_CONTENT_ID} ref={mainRef} tabIndex={-1} className="app-main">
					<Outlet />
				</main>
			</div>
		</div>
	);

	return (
		<ToastProvider>
			<a className="skip-link" href={`#${MAIN_CONTENT_ID}`}>
				{t('layout.skipToContent')}
			</a>
			{/* Always mounted, so the shell is not rebuilt when the session resolves; the uploads still belong to it. */}
			<UploadsProvider sessionKey={user?.id ?? null}>
				<ViewModeProvider>{shell}</ViewModeProvider>
			</UploadsProvider>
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
