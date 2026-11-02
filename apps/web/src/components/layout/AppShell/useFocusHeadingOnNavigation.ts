import { useEffect, useRef, type RefObject } from 'react';
import { useLocation } from 'react-router';

/**
 * After a client-side navigation, moves focus to the new page's `h1` inside the container, so
 * keyboard and screen-reader users land on (and hear) the new page. The first load keeps the
 * browser's own focus.
 */
export function useFocusHeadingOnNavigation(containerRef: RefObject<HTMLElement | null>): void {
	const { pathname } = useLocation();
	const previousPathnameRef = useRef(pathname);

	useEffect(() => {
		// Comparing paths, not counting renders, keeps StrictMode's double effect from stealing focus on load.
		if (previousPathnameRef.current === pathname) {
			return;
		}

		previousPathnameRef.current = pathname;
		containerRef.current?.querySelector('h1')?.focus();
	}, [pathname, containerRef]);
}
