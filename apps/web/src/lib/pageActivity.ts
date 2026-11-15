// The browser's word for a tab in the background or minimized.
const HIDDEN_TAB: DocumentVisibilityState = 'hidden';

/**
 * Resolves once the tab is visible and the browser has a network: work that repeats on its own
 * (polling) waits here instead of asking in a hidden tab or with no connection.
 */
export function whenPageActive(): Promise<void> {
	if (isPageActive()) {
		return Promise.resolve();
	}

	return new Promise((resolve) => {
		function handleChange(): void {
			if (!isPageActive()) {
				return;
			}

			document.removeEventListener('visibilitychange', handleChange);
			window.removeEventListener('online', handleChange);
			resolve();
		}

		document.addEventListener('visibilitychange', handleChange);
		window.addEventListener('online', handleChange);
	});
}

function isPageActive(): boolean {
	return document.visibilityState !== HIDDEN_TAB && navigator.onLine;
}
