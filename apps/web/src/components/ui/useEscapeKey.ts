import { useEffect, useLayoutEffect, useRef } from 'react';

/**
 * Calls `onEscape` when Escape is pressed anywhere on the page, while `isActive`.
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

		function handleKeyDown(event: KeyboardEvent): void {
			if (event.key !== 'Escape') {
				return;
			}

			event.preventDefault();
			onEscapeRef.current();
		}

		document.addEventListener('keydown', handleKeyDown);

		return () => document.removeEventListener('keydown', handleKeyDown);
	}, [isActive]);
}
