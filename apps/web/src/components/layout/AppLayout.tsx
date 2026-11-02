import { X } from 'lucide-react';
import { useId, useRef, type CSSProperties, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useMatch } from 'react-router';

import AssistantProvider from '@/components/assistant/AssistantProvider';
import ItemDragProvider from '@/components/drive/ItemDragProvider';
import ViewModeProvider from '@/components/drive/ViewModeProvider';
import CommandPaletteHost from '@/components/palette/CommandPaletteHost';
import ShortcutsProvider from '@/components/shortcuts/ShortcutsProvider';
import SpotlightProvider from '@/components/spotlight/SpotlightProvider';
import ToastProvider from '@/components/toast/ToastProvider';
import IconButton from '@/components/ui/IconButton';
import UploadsProvider from '@/components/uploads/UploadsProvider';
import { ROUTES } from '@/constants/routes';
import { useCurrentUser } from '@/hooks/useCurrentUser';

import BrandMark from './BrandMark';
import LanguageSwitcher from './LanguageSwitcher';
import MainNav from './MainNav';
import MobileBar from './MobileBar';
import NewMenu from './NewMenu';
import NotificationsMenu from './NotificationsMenu';
import SearchForm from './SearchForm';
import SessionMenu from './SessionMenu';
import SidebarResizer from './SidebarResizer';
import StorageMeter from './StorageMeter';
import ThemeSwitcher from './ThemeSwitcher';
import { describeApiHealth, useApiHealth } from './useApiHealth';
import { useFocusHeadingOnNavigation } from './useFocusHeadingOnNavigation';
import { useNavDrawer } from './useNavDrawer';
import { useSidebarWidth } from './useSidebarWidth';

const MAIN_CONTENT_ID = 'main-content';

/**
 * Signed in, the drive sits beside a sidebar (New, the views, the space used) under a search bar,
 * which on a narrow screen slides in as a drawer from a menu button; anyone else (signing in,
 * opening a shared link) gets a plain bar above the page. Both are the same markup, laid out by
 * `data-layout`.
 */
export default function AppLayout(): ReactElement {
	const { t } = useTranslation();
	const mainRef = useRef<HTMLElement>(null);
	const apiHealth = useApiHealth();
	const currentUser = useCurrentUser();
	const user = currentUser.status === 'signedIn' ? currentUser.user : null;
	// Leaving the results empties the search field; arriving there fills it from the address.
	const searchFormKey = useMatch(ROUTES.search) === null ? 'elsewhere' : 'results';
	const navId = useId();
	const { toggleRef, closeRef, ...drawer } = useNavDrawer();
	const sidebarWidth = useSidebarWidth();
	const isResizable = user !== null && !drawer.isDrawer;
	// The chosen width only where the sidebar sits beside the page; the drawer keeps its own.
	const shellStyle: (CSSProperties & Record<'--sidebar-width', string>) | undefined = isResizable
		? { '--sidebar-width': `${String(sidebarWidth.width)}px` }
		: undefined;
	// While the drawer is open, the page behind it is out of reach of the keyboard and screen readers.
	const isPageInert = drawer.isOpen && drawer.isDrawer;

	useFocusHeadingOnNavigation(mainRef);

	// Until the API says who is there, neither layout is drawn: the signed-out one would show its bar
	// for a moment and then jump to the sidebar (the page's largest layout shift on every load).
	const shell =
		currentUser.status === 'loading' ? (
			<div className="shell" data-layout="pending" aria-busy="true" />
		) : (
			<div className="shell" data-layout={user === null ? 'public' : 'app'} data-nav={drawer.isOpen ? 'open' : undefined} style={shellStyle}>
				<header id={navId} className="app-sidebar">
					<Link className="brand" to={ROUTES.home}>
						<BrandMark />
						<span className="brand-name">{t('app.name')}</span>
					</Link>
					{/* One bell at a time, the sidebar's or the narrow screen's bar's: two would poll and read twice. */}
					{user !== null && !drawer.isDrawer && (
						<span className="sidebar-notifications">
							<NotificationsMenu placement="below-start" />
						</span>
					)}
					{user !== null && (
						<span className="nav-close">
							<IconButton ref={closeRef} label={t('layout.closeMenu')} icon={X} onClick={drawer.close} />
						</span>
					)}
					{/* Under the brand, near the top however long the folders get: one click, "/" or "N" away. */}
					{user !== null && (
						<div className="sidebar-actions">
							<SearchForm key={searchFormKey} />
							<CommandPaletteHost />
							<NewMenu rootFolderId={user.rootFolderId} />
						</div>
					)}
					<div className="sidebar-nav">
						<MainNav />
					</div>
					{user !== null && <StorageMeter />}
					<div className="sidebar-foot">
						{/* Signed in, the API status and the language picker live in the account menu instead. */}
						{user === null && (
							<>
								<p role="status" className="api-status" data-state={apiHealth.status}>
									{describeApiHealth(apiHealth, t)}
								</p>
								<LanguageSwitcher />
								<ThemeSwitcher />
							</>
						)}
						<SessionMenu />
					</div>
					{/* Last in the sidebar: the Tab order reaches its edge after what it holds. */}
					{isResizable && (
						<SidebarResizer width={sidebarWidth.width} controls={navId} onResize={sidebarWidth.setWidth} onReset={sidebarWidth.reset} />
					)}
				</header>
				{/* Keyed by the person: signing out, or in as someone else, starts the conversation over. */}
				{drawer.isOpen && (
					// A mouse and touch shortcut only: Escape and the drawer's close button do the same for the keyboard.
					<div className="nav-backdrop" aria-hidden="true" onClick={drawer.close} />
				)}
				<AssistantProvider key={user?.id ?? 'signed-out'}>
					<div className="main-column" inert={isPageInert}>
						{user !== null && (
							<MobileBar toggleRef={toggleRef} isOpen={drawer.isOpen} navId={navId} hasNotifications={drawer.isDrawer} onOpen={drawer.open} />
						)}
						{/* tabIndex -1: the skip link moves focus here without adding a Tab stop. */}
						<main id={MAIN_CONTENT_ID} ref={mainRef} tabIndex={-1} className="app-main">
							<Outlet />
						</main>
					</div>
				</AssistantProvider>
			</div>
		);

	return (
		<ToastProvider>
			<a className="skip-link" href={`#${MAIN_CONTENT_ID}`}>
				{t('layout.skipToContent')}
			</a>
			{/* Always mounted, so the shell is not rebuilt when the session resolves; the uploads still belong to it. */}
			{/* Outside the uploads, which point out each file they finish. */}
			<SpotlightProvider>
				<UploadsProvider sessionKey={user?.id ?? null}>
					<ViewModeProvider>
						<ShortcutsProvider>
							<ItemDragProvider>{shell}</ItemDragProvider>
						</ShortcutsProvider>
					</ViewModeProvider>
				</UploadsProvider>
			</SpotlightProvider>
		</ToastProvider>
	);
}
