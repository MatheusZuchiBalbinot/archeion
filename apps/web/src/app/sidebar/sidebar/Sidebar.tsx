import { X } from 'lucide-react';
import type { ReactElement, RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useMatch } from 'react-router';

import type { MeResponse } from '@archeion/shared';

import BrandMark from '@/components/ui/brandMark/BrandMark';
import IconButton from '@/components/ui/IconButton';
import { ROUTES } from '@/constants/routes';
import NotificationsMenu from '@/features/notifications/notificationsMenu/NotificationsMenu';
import StorageMeter from '@/features/storage/storageMeter/StorageMeter';

import CommandPaletteHost from '../../CommandPaletteHost';
import LanguageSwitcher from '../../preferences/LanguageSwitcher';
import ThemeSwitcher from '../../preferences/themeSwitcher/ThemeSwitcher';
import { describeApiHealth, useApiHealth } from '../../useApiHealth';
import MainNav from '../mainNav/MainNav';
import NewMenu from '../newMenu/NewMenu';
import SearchForm from '../searchForm/SearchForm';
import SessionMenu from '../sessionMenu/SessionMenu';
import SidebarResizer from '../sidebarResizer/SidebarResizer';
import type { SidebarWidth } from '../useSidebarWidth';
import styles from './Sidebar.module.css';

type SidebarProps = {
	// Null for someone signed out: the same bar, with the language, the theme and the API's status.
	readonly user: MeResponse | null;
	readonly id: string;
	// On a narrow screen the sidebar is a drawer, with its own close button and no bell of its own.
	readonly isDrawer: boolean;
	readonly closeRef: RefObject<HTMLButtonElement | null>;
	readonly onClose: () => void;
	// Null where the width is not the person's to set: signed out, or in the drawer.
	readonly resizable: SidebarWidth | null;
};

export default function Sidebar({ user, id, isDrawer, closeRef, onClose, resizable }: SidebarProps): ReactElement {
	const { t } = useTranslation();
	const apiHealth = useApiHealth();
	// Leaving the results empties the search field; arriving there fills it from the address.
	const searchFormKey = useMatch(ROUTES.search) === null ? 'elsewhere' : 'results';

	return (
		<header id={id} className="app-sidebar">
			<Link className="brand" to={ROUTES.home}>
				<BrandMark />
				<span className="brand-name">{t('app.name')}</span>
			</Link>
			{/* One bell at a time, the sidebar's or the narrow screen's bar's: two would poll and read twice. */}
			{user !== null && !isDrawer && (
				<span className="sidebar-notifications">
					<NotificationsMenu placement="below-start" />
				</span>
			)}
			{user !== null && (
				<span className="nav-close">
					<IconButton ref={closeRef} label={t('layout.closeMenu')} icon={X} onClick={onClose} />
				</span>
			)}
			{/* Under the brand, near the top however long the folders get: one click, "/" or "N" away. */}
			{user !== null && (
				<div className={styles.sidebarActions}>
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
			{resizable !== null && <SidebarResizer width={resizable.width} controls={id} onResize={resizable.setWidth} onReset={resizable.reset} />}
		</header>
	);
}
