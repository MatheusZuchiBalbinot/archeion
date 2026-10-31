import { useSyncExternalStore } from 'react';

/**
 * Whether a media query matches now, kept up to date as the window changes.
 */
export function useMediaQuery(query: string): boolean {
	function subscribe(onChange: () => void): () => void {
		const list = window.matchMedia(query);

		list.addEventListener('change', onChange);

		return () => list.removeEventListener('change', onChange);
	}

	return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
}
