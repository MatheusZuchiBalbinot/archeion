import { useId, useRef, type CSSProperties, type ReactElement } from 'react';
import { Outlet } from 'react-router';

import type { MeResponse } from '@archeion/shared';

import AssistantProvider from '@/components/assistant/AssistantProvider/AssistantProvider';

import MobileBar from '../MobileBar/MobileBar';
import Sidebar from '../Sidebar/Sidebar';
import { useSidebarWidth } from '../useSidebarWidth/useSidebarWidth';
import { useFocusHeadingOnNavigation } from './useFocusHeadingOnNavigation';
import { useNavDrawer } from './useNavDrawer';

type AppShellProps = {
	// Null for someone signed out, who gets the plain bar instead of the sidebar.
	readonly user: MeResponse | null;
	readonly mainContentId: string;
};

/**
 * The sidebar beside the page, or, on a narrow screen, the page under a bar whose menu button slides
 * the sidebar in as a drawer. Signed out, the same markup is a plain bar above the page.
 */
export default function AppShell({ user, mainContentId }: AppShellProps): ReactElement {
	const mainRef = useRef<HTMLElement>(null);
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

	return (
		<div className="shell" data-layout={user === null ? 'public' : 'app'} data-nav={drawer.isOpen ? 'open' : undefined} style={shellStyle}>
			<Sidebar
				user={user}
				id={navId}
				isDrawer={drawer.isDrawer}
				closeRef={closeRef}
				onClose={drawer.close}
				resizable={isResizable ? sidebarWidth : null}
			/>
			{drawer.isOpen && (
				// A mouse and touch shortcut only: Escape and the drawer's close button do the same for the keyboard.
				<div className="nav-backdrop" aria-hidden="true" onClick={drawer.close} />
			)}
			{/* Keyed by the person: signing out, or in as someone else, starts the conversation over. */}
			<AssistantProvider key={user?.id ?? 'signed-out'}>
				<div className="main-column" inert={isPageInert}>
					{user !== null && (
						<MobileBar toggleRef={toggleRef} isOpen={drawer.isOpen} navId={navId} hasNotifications={drawer.isDrawer} onOpen={drawer.open} />
					)}
					{/* tabIndex -1: the skip link moves focus here without adding a Tab stop. */}
					<main id={mainContentId} ref={mainRef} tabIndex={-1} className="app-main">
						<Outlet />
					</main>
				</div>
			</AssistantProvider>
		</div>
	);
}
