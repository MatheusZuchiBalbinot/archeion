import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

// What answers Escape now, the last opened last: a menu opened inside the sidebar drawer closes
// before the drawer does. Each entry leaves as its owner closes or unmounts.
const activeHandlers: Array<RefObject<() => void>> = [];

/**
 * Calls `onEscape` when Escape is pressed anywhere on the page, while `isActive`. Of several active
 * at once, only the one activated last answers, one Escape at a time; a control that keeps Escape
 * for itself (a select's list) stops it before it gets here.
 */
export function useEscapeKey(isActive: boolean, onEscape: () => void): void {
	const onEscapeRef = useRef(onEscape);

	// The latest callback without re-subscribing on every render.
	useLayoutEffect(() => {
		onEscapeRef.current = onEscape;
	}, [onEscape]);

	useEffect(() => {
		if (!isActive) {
			return;
		}

		const entry = onEscapeRef;

		activeHandlers.push(entry);

		if (activeHandlers.length === 1) {
			document.addEventListener('keydown', handleKeyDown);
		}

		return () => {
			activeHandlers.splice(activeHandlers.lastIndexOf(entry), 1);

			if (activeHandlers.length === 0) {
				document.removeEventListener('keydown', handleKeyDown);
			}
		};
	}, [isActive]);
}

function handleKeyDown(event: KeyboardEvent): void {
	const isUnhandledEscape = event.key === 'Escape' && !event.defaultPrevented;
	const top = activeHandlers.at(-1);

	if (!isUnhandledEscape || top === undefined) {
		return;
	}

	event.preventDefault();
	top.current();
}
