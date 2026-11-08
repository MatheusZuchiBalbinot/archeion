import { useEffect } from 'react';

// Where the browser has no idle callback, a moment after the page settles does the same.
const FALLBACK_DELAY_MS = 2000;

/**
 * Fetches a module loaded on demand once the page is idle, so the first time it is needed it is
 * already there, without weighing on the page's first paint.
 */
export function usePreloadWhenIdle(load: () => Promise<unknown>): void {
	useEffect(() => {
		// A failed preload is retried by the lazy import itself when the module is first used.
		const preload = (): void => void load().catch(() => undefined);

		if (typeof requestIdleCallback === 'undefined') {
			const timer = setTimeout(preload, FALLBACK_DELAY_MS);

			return () => clearTimeout(timer);
		}

		const handle = requestIdleCallback(preload);

		return () => cancelIdleCallback(handle);
	}, [load]);
}
