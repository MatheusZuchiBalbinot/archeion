import { useEffect } from 'react';

import { useLatest } from '@/hooks/useLatest';

/**
 * Calls `onChange` when anything on the page scrolls or the window resizes, while `isActive`.
 */
export function useViewportChange(isActive: boolean, onChange: () => void): void {
	const onChangeRef = useLatest(onChange);

	useEffect(() => {
		if (!isActive) {
			return;
		}

		function handleChange(): void {
			onChangeRef.current();
		}

		// Capture: a scroll inside a container, like a dialog or the sidebar, does not bubble.
		document.addEventListener('scroll', handleChange, true);
		window.addEventListener('resize', handleChange);

		return () => {
			document.removeEventListener('scroll', handleChange, true);
			window.removeEventListener('resize', handleChange);
		};
	}, [isActive, onChangeRef]);
}
