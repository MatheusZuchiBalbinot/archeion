import { useEffect } from 'react';

import { useLatest } from '@/hooks/useLatest';

/**
 * Calls `onDismiss` once after `delayMs`, or never when `delayMs` is null.
 */
export function useAutoDismiss(onDismiss: () => void, delayMs: number | null): void {
	const onDismissRef = useLatest(onDismiss);

	useEffect(() => {
		if (delayMs === null) {
			return;
		}

		const timer = setTimeout(() => onDismissRef.current(), delayMs);

		return () => clearTimeout(timer);
	}, [delayMs, onDismissRef]);
}
