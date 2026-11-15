import { useDeferredValue } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';

// What a phone's screen shows of a list, with a margin.
const FIRST_ROWS = 20;
// The history entry a page load starts on, before any navigation.
const FIRST_ENTRY_KEY = 'default';

/**
 * How many of a list's rows to draw now. With the data, the ones on screen; the rest follows at a
 * lower priority, which React renders in short slices, so a long list's first render never holds
 * the page (50 rows at once were most of a phone's blocking time). Back and forward draw them all at
 * once: the browser puts the scroll back right away, and needs the whole list to do it.
 */
export function useRowsInStages(total: number): number {
	const navigationType = useNavigationType();
	const { key } = useLocation();
	const isHistoryReturn = navigationType === NavigationType.Pop && key !== FIRST_ENTRY_KEY;
	const firstCount = isHistoryReturn ? total : Math.min(total, FIRST_ROWS);

	return useDeferredValue(total, firstCount);
}
