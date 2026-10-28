import { useEffect, useLayoutEffect, useRef } from 'react';

/**
 * Calls `onDismiss` once after `delayMs`, or never when `delayMs` is null.
 */
export function useAutoDismiss(onDismiss: () => void, delayMs: number | null): void {
	const onDismissRef = useRef(onDismiss);

	// The latest callback without restarting the timer on every render.
	useLayoutEffect(() => {
		onDismissRef.current = onDismiss;
	}, [onDismiss]);

	useEffect(() => {
		if (delayMs === null) {
			return;
		}

		const timer = setTimeout(() => onDismissRef.current(), delayMs);

		return () => clearTimeout(timer);
	}, [delayMs]);
}
