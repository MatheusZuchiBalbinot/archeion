import { useEffect, useRef, type RefObject } from 'react';
import { useLocation } from 'react-router';

// A page loaded on demand draws its heading once its code arrives: on a slow network that takes a
// moment, past which the person has likely moved on by themselves.
const HEADING_WAIT_MS = 5000;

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
			return undefined;
		}

		previousPathnameRef.current = pathname;

		const container = containerRef.current;

		if (container === null) {
			return undefined;
		}

		return focusHeadingWhenDrawn(container);
	}, [pathname, containerRef]);
}

// Focuses the heading now, or as soon as the page draws it; the next navigation stops the wait.
function focusHeadingWhenDrawn(container: HTMLElement): () => void {
	const heading = container.querySelector('h1');

	if (heading !== null) {
		heading.focus();

		return () => undefined;
	}

	const observer = new MutationObserver(focusOnceDrawn);
	const timer = setTimeout(stop, HEADING_WAIT_MS);

	function focusOnceDrawn(): void {
		const drawn = container.querySelector('h1');

		if (drawn === null) {
			return;
		}

		drawn.focus();
		stop();
	}

	function stop(): void {
		observer.disconnect();
		clearTimeout(timer);
	}

	observer.observe(container, { childList: true, subtree: true });

	return stop;
}
