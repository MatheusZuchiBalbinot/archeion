import { useEffect, useLayoutEffect, useRef } from 'react';

import { useSpotlight } from './spotlightContext';

/**
 * Marks the page's item when the person leaves it, so the list they land on points it out: the
 * folder they came back from or, from a deeper folder, the one above it that the list holds.
 */
export function useMarkOnLeave(candidateIds: ReadonlyArray<string>): void {
	const { markItems } = useSpotlight();
	const candidatesRef = useRef(candidateIds);

	useLayoutEffect(() => {
		candidatesRef.current = candidateIds;
	});

	useEffect(() => {
		const candidates = candidatesRef;

		return () => markItems(candidates.current);
	}, [markItems]);
}
