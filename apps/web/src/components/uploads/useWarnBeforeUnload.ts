import { useEffect } from 'react';

/**
 * While `isActive`, closing or reloading the tab asks the person first: the browser shows its own
 * confirmation, since leaving the page stops what it is doing.
 */
export function useWarnBeforeUnload(isActive: boolean): void {
	useEffect(() => {
		if (!isActive) {
			return;
		}

		function handleBeforeUnload(event: BeforeUnloadEvent): void {
			event.preventDefault();
		}

		window.addEventListener('beforeunload', handleBeforeUnload);

		return () => window.removeEventListener('beforeunload', handleBeforeUnload);
	}, [isActive]);
}
