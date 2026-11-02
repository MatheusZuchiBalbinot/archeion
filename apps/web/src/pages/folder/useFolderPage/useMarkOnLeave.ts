import { useEffect } from 'react';

import { useSpotlight } from '@/components/spotlight/spotlightContext/spotlightContext';
import { useLatest } from '@/hooks/useLatest';

/**
 * Marks the page's item when the person leaves it, so the list they land on points it out: the
 * folder they came back from or, from a deeper folder, the one above it that the list holds.
 */
export function useMarkOnLeave(candidateIds: ReadonlyArray<string>): void {
	const { markItems } = useSpotlight();
	const candidatesRef = useLatest(candidateIds);

	useEffect(() => {
		const candidates = candidatesRef;

		return () => markItems(candidates.current);
	}, [markItems, candidatesRef]);
}
