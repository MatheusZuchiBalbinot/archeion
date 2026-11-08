import { useEffect, useRef, useState, type RefObject } from 'react';

// Far enough ahead that the next group is drawn before scrolling, or moving with Tab, reaches it.
const ROOT_MARGIN = '1500px';

export type GroupWindow<TSection extends Element, TGrid extends HTMLElement> = {
	readonly sectionRef: RefObject<TSection | null>;
	readonly gridRef: RefObject<TGrid | null>;
	// Whether the group's photos are drawn; when not, `heldHeight` keeps their place.
	readonly isShown: boolean;
	readonly heldHeight: number | null;
};

/**
 * Draws a group of photos only while it is near the screen: a library scrolled through would
 * otherwise keep every photo it passed in the page. A group far away keeps the height it had when
 * last drawn, so the page does not jump; one never drawn yet (the newest at the end) is drawn.
 */
export function useGroupWindow<TSection extends Element, TGrid extends HTMLElement>(): GroupWindow<TSection, TGrid> {
	const sectionRef = useRef<TSection>(null);
	const gridRef = useRef<TGrid>(null);
	const [isNear, setIsNear] = useState(true);
	const [heldHeight, setHeldHeight] = useState<number | null>(null);

	useEffect(() => {
		const section = sectionRef.current;
		// Without IntersectionObserver (old browsers, jsdom) every group is drawn.
		const canObserve = section !== null && typeof IntersectionObserver !== 'undefined';

		if (!canObserve) {
			return;
		}

		const observer = new IntersectionObserver(handleEntries, { rootMargin: ROOT_MARGIN });

		function handleEntries(entries: ReadonlyArray<IntersectionObserverEntry>): void {
			const isIntersecting = entries.some((entry) => entry.isIntersecting);
			const grid = gridRef.current;

			// Measured on the way out, while the photos are still there.
			if (!isIntersecting && grid !== null) {
				setHeldHeight(grid.getBoundingClientRect().height);
			}

			setIsNear(isIntersecting);
		}

		observer.observe(section);

		return () => observer.disconnect();
	}, []);

	return { sectionRef, gridRef, isShown: isNear || heldHeight === null, heldHeight };
}
