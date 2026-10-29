import { useEffect, useRef, useState, type RefObject } from 'react';

// Starts a little before the element scrolls in, so the image is there when it arrives.
const ROOT_MARGIN = '200px';

/**
 * Whether the element has come near the screen. Once it has, it stays true: this is for loading
 * something once, not for tracking visibility.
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

		const observer = new IntersectionObserver(handleEntries, { rootMargin: ROOT_MARGIN });

		function handleEntries(entries: ReadonlyArray<IntersectionObserverEntry>): void {
			if (!entries.some((entry) => entry.isIntersecting)) {
				return;
			}

			setIsInView(true);
			observer.disconnect();
		}

		observer.observe(element);

		return () => observer.disconnect();
	}, [isInView]);

	return [ref, isInView];
}
