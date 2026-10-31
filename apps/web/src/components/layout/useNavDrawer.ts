import { useEffect, useRef, useState, type RefObject } from 'react';
import { useLocation } from 'react-router';

import { useEscapeKey } from '@/components/ui/useEscapeKey';
import { useMediaQuery } from '@/hooks/useMediaQuery';

export type NavDrawer = {
	readonly isOpen: boolean;
	// The narrow layout, where the sidebar is a drawer; elsewhere it is always on screen.
	readonly isDrawer: boolean;
	readonly open: () => void;
	readonly close: () => void;
	readonly toggleRef: RefObject<HTMLButtonElement | null>;
	readonly closeRef: RefObject<HTMLButtonElement | null>;
};

// The same width as the CSS that turns the sidebar into a drawer (shell.css).
const DRAWER_QUERY = '(max-width: 54rem)';

/**
 * The sidebar as a drawer on a narrow screen: the menu button opens it with the focus inside, and
 * Escape, the backdrop or its close button shut it with the focus back on the menu button. Opening
 * a page from it shuts it too, as does the window growing past the narrow layout.
 */
export function useNavDrawer(): NavDrawer {
	const { pathname } = useLocation();
	const isDrawer = useMediaQuery(DRAWER_QUERY);
	const [isOpen, setIsOpen] = useState(false);
	const [openedOn, setOpenedOn] = useState(pathname);
	const toggleRef = useRef<HTMLButtonElement>(null);
	const closeRef = useRef<HTMLButtonElement>(null);

	// Reset while rendering, React's way to drop state the new page or the wider window makes stale;
	// the new page moves the focus to its own heading.
	if (isOpen && (openedOn !== pathname || !isDrawer)) {
		setIsOpen(false);
	}

	function open(): void {
		setOpenedOn(pathname);
		setIsOpen(true);
	}

	function close(): void {
		setIsOpen(false);
		toggleRef.current?.focus();
	}

	useEffect(() => {
		if (!isOpen) {
			return;
		}

		closeRef.current?.focus();
	}, [isOpen]);

	useEscapeKey(isOpen, close);

	return { isOpen, isDrawer, open, close, toggleRef, closeRef };
}
