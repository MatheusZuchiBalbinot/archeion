import { useId, useRef, type CSSProperties, type ReactElement } from 'react';
import { Outlet } from 'react-router';

import type { MeResponse } from '@archeion/shared';

import appStyles from '@/app/app.module.css';
import AssistantProvider from '@/features/assistant/AssistantProvider';
import DemoNotice from '@/features/session/demoNotice/DemoNotice';

import MobileBar from '../mobileBar/MobileBar';
import NewActionsProvider from '../newActions/NewActionsProvider';
import Sidebar from '../sidebar/sidebar/Sidebar';
import { useSidebarWidth } from '../sidebar/useSidebarWidth';
import styles from './AppShell.module.css';
import { useDriveEvents } from './useDriveEvents';
import { useFocusHeadingOnNavigation } from './useFocusHeadingOnNavigation';
import { useLoadLocaleData } from './useLoadLocaleData';
import { useNavDrawer } from './useNavDrawer';

type AppShellProps = {
	// Null for someone signed out, who gets the plain bar instead of the sidebar.
	readonly user: MeResponse | null;
	readonly mainContentId: string;
};

export default function AppShell({ user, mainContentId }: AppShellProps): ReactElement {
	const mainRef = useRef<HTMLElement>(null);
	const navId = useId();
	const { toggleRef, closeRef, searchRef, ...drawer } = useNavDrawer();
	const sidebarWidth = useSidebarWidth();
	const isResizable = user !== null && !drawer.isDrawer;
	// The chosen width only where the sidebar sits beside the page; the drawer keeps its own.
	const shellStyle: (CSSProperties & Record<'--sidebar-width', string>) | undefined = isResizable
		? { '--sidebar-width': `${String(sidebarWidth.width)}px` }
		: undefined;
	// While the drawer is open, the page behind it is out of reach of the keyboard and screen readers.
	const isPageInert = drawer.isOpen && drawer.isDrawer;

	useFocusHeadingOnNavigation(mainRef);
	useLoadLocaleData();
	useDriveEvents(user);

	const shell = (
		<div
			className={appStyles.shell}
			data-layout={user === null ? 'public' : 'app'}
			data-nav={drawer.isOpen ? 'open' : undefined}
			style={shellStyle}
		>
			<Sidebar
				user={user}
				id={navId}
				isDrawer={drawer.isDrawer}
				closeRef={closeRef}
				onClose={drawer.close}
				resizable={isResizable ? sidebarWidth : null}
				searchRef={searchRef}
			/>
			{drawer.isOpen && (
				// A mouse and touch shortcut only: Escape and the drawer's close button do the same for the keyboard.
				<div className={styles.navBackdrop} aria-hidden="true" onClick={drawer.close} />
			)}
			{/* Keyed by the person: signing out, or in as someone else, starts the conversation over. */}
			<AssistantProvider key={user?.id ?? 'signed-out'}>
				<div className={styles.mainColumn} inert={isPageInert}>
					{user !== null && (
						<MobileBar
							toggleRef={toggleRef}
							isOpen={drawer.isOpen}
							navId={navId}
							isNarrow={drawer.isDrawer}
							onOpen={drawer.open}
							onSearch={drawer.openToSearch}
						/>
					)}
					{user?.isDemo === true && <DemoNotice />}
					{/* tabIndex -1: the skip link moves focus here without adding a Tab stop. */}
					<main id={mainContentId} ref={mainRef} tabIndex={-1} className={styles.appMain}>
						<Outlet />
					</main>
				</div>
			</AssistantProvider>
		</div>
	);

	// "New" signed in only: its pickers and dialogs once for the sidebar, the narrow bar and the palette.
	return user === null ? shell : <NewActionsProvider rootFolderId={user.rootFolderId}>{shell}</NewActionsProvider>;
}
