import { useEffect, useRef, useState, type RefObject } from 'react';

// Starts a little before the element scrolls in, so the image is there when it arrives.
const ROOT_MARGIN = '200px';
// How long the element stays near the screen before it counts: a grid flung past asks nothing for
// the photos that only flashed by, each of which would cost a link and the original's transfer.
const DWELL_MS = 150;

/**
 * Whether the element has come near the screen and stayed a moment. Once it has, it stays true:
 * this is for loading something once, not for tracking visibility.
 */
export function useInView<TElement extends Element>(): [RefObject<TElement | null>, boolean] {
	const ref = useRef<TElement>(null);
	// Without IntersectionObserver (old browsers, jsdom) everything counts as in view.
	const [isInView, setIsInView] = useState(() => typeof IntersectionObserver === 'undefined');

	useEffect(() => {
		const element = ref.current;

		if (isInView || element === null) {
			return;
		}

		let dwellTimer: ReturnType<typeof setTimeout> | undefined;
		const observer = new IntersectionObserver(handleEntries, { rootMargin: ROOT_MARGIN });

		function handleEntries(entries: ReadonlyArray<IntersectionObserverEntry>): void {
			clearTimeout(dwellTimer);

			if (!entries.some((entry) => entry.isIntersecting)) {
				return;
			}

			dwellTimer = setTimeout(markInView, DWELL_MS);
		}

		function markInView(): void {
			setIsInView(true);
			observer.disconnect();
		}

		observer.observe(element);

		return () => {
			clearTimeout(dwellTimer);
			observer.disconnect();
		};
	}, [isInView]);

	return [ref, isInView];
}
