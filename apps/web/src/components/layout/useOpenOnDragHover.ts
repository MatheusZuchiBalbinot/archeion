import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

export type OpenOnDragHover = {
	readonly onDragEnter: () => void;
	readonly cancel: () => void;
};

// Long enough not to open every folder the pointer crosses on its way, short enough not to wait.
const OPEN_DELAY_MS = 600;

/**
 * While something is dragged over a closed folder of the tree, opens it after a short pause, so a
 * folder further down can be reached without letting go. Leaving or dropping cancels the pause.
 */
export function useOpenOnDragHover(isOpen: boolean, open: () => void): OpenOnDragHover {
	const timerRef = useRef<number | null>(null);
	const openRef = useRef(open);

	// The latest callback without restarting the pause on every render.
	useLayoutEffect(() => {
		openRef.current = open;
	}, [open]);

	useEffect(() => () => clearTimer(timerRef), []);

	function start(): void {
		if (isOpen || timerRef.current !== null) {
			return;
		}

		timerRef.current = window.setTimeout(() => {
			timerRef.current = null;
			openRef.current();
		}, OPEN_DELAY_MS);
	}

	return { onDragEnter: start, cancel: () => clearTimer(timerRef) };
}

function clearTimer(timerRef: RefObject<number | null>): void {
	if (timerRef.current === null) {
		return;
	}

	window.clearTimeout(timerRef.current);
	timerRef.current = null;
}
