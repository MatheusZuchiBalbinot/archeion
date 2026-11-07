import { useEffect } from 'react';

import { useSpotlight } from '@/features/items/spotlight/spotlightContext';
import { useLatest } from '@/hooks/useLatest';

/**
 * Marks the page's item when the person leaves it, so the list they land on points it out: the
 * folder they came back from or, from a deeper folder, the one above it that the list holds.
 */
export function useMarkOnLeave(candidateIds: ReadonlyArray<string>): void {
	const { markLeftBehind } = useSpotlight();
	const candidatesRef = useLatest(candidateIds);

	useEffect(() => {
		const candidates = candidatesRef;

		return () => markLeftBehind(candidates.current);
	}, [markLeftBehind, candidatesRef]);
}
