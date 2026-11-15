import { useEffect, useRef, useState, type RefObject } from 'react';
import { useLocation } from 'react-router';

import { useEscapeKey } from '@/hooks/useEscapeKey';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { narrowerThan } from '@/theme/breakpoints';

export type NavDrawer = {
	readonly isOpen: boolean;
	// The narrow layout, where the sidebar is a drawer; elsewhere it is always on screen.
	readonly isDrawer: boolean;
	readonly open: () => void;
	// Opens it with the focus in the search field: the narrow screen's search button.
	readonly openToSearch: () => void;
	readonly close: () => void;
	readonly toggleRef: RefObject<HTMLButtonElement | null>;
	readonly closeRef: RefObject<HTMLButtonElement | null>;
	readonly searchRef: RefObject<HTMLInputElement | null>;
};

const DRAWER_QUERY = narrowerThan('drawer');

/**
 * The sidebar as a drawer on a narrow screen: the menu button opens it with the focus inside (the
 * search button, in its search field), and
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
	const searchRef = useRef<HTMLInputElement>(null);
	const [isOpeningToSearch, setIsOpeningToSearch] = useState(false);
	// Closed by the person, not by a new page: the menu button takes the focus back.
	const isReturningFocusRef = useRef(false);

	// Reset while rendering, React's way to drop state the new page or the wider window makes stale;
	// the new page moves the focus to its own heading.
	if (isOpen && (openedOn !== pathname || !isDrawer)) {
		setIsOpen(false);
	}

	function open(): void {
		setOpenedOn(pathname);
		setIsOpeningToSearch(false);
		setIsOpen(true);
	}

	function openToSearch(): void {
		setOpenedOn(pathname);
		setIsOpeningToSearch(true);
		setIsOpen(true);
	}

	function close(): void {
		isReturningFocusRef.current = true;
		setIsOpen(false);
	}

	// After the render that closes it: until then the menu button sits in the inert page, where it
	// cannot take the focus.
	useEffect(() => {
		const shouldReturnFocus = !isOpen && isReturningFocusRef.current;

		if (!shouldReturnFocus) {
			return;
		}

		isReturningFocusRef.current = false;
		toggleRef.current?.focus();
	}, [isOpen]);

	useEffect(() => {
		if (!isOpen) {
			return;
		}

		const target = isOpeningToSearch ? searchRef.current : closeRef.current;

		target?.focus();
	}, [isOpen, isOpeningToSearch]);

	useEscapeKey(isOpen, close);

	return { isOpen, isDrawer, open, openToSearch, close, toggleRef, closeRef, searchRef };
}
