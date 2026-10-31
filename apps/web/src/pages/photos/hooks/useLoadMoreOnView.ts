import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

// Starts the next page a little before the end of the grid scrolls in.
const ROOT_MARGIN = '600px';

/**
 * Calls `loadMore` each time the element comes near the screen while `isEnabled`: the end of a
 * grid that loads its next page as it is reached. The "Load more" button stays for the keyboard.
 */
export function useLoadMoreOnView<TElement extends Element>(isEnabled: boolean, loadMore: () => void): RefObject<TElement | null> {
	const ref = useRef<TElement>(null);
	const loadMoreRef = useRef(loadMore);

	useLayoutEffect(() => {
		loadMoreRef.current = loadMore;
	}, [loadMore]);

	useEffect(() => {
		const element = ref.current;
		const canObserve = isEnabled && element !== null && typeof IntersectionObserver !== 'undefined';

		if (!canObserve) {
			return;
		}

		const observer = new IntersectionObserver(handleEntries, { rootMargin: ROOT_MARGIN });

		function handleEntries(entries: ReadonlyArray<IntersectionObserverEntry>): void {
			if (entries.some((entry) => entry.isIntersecting)) {
				loadMoreRef.current();
			}
		}

		observer.observe(element);

		return () => observer.disconnect();
	}, [isEnabled]);

	return ref;
}
