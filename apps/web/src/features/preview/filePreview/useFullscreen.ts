import { useEffect, useState } from 'react';

export type Fullscreen = {
	readonly isFullscreen: boolean;
	// False where the browser has no full screen for a page element (Safari on the iPhone).
	readonly isSupported: boolean;
	// Fills the screen with the element around `trigger` that matches `selector`, or leaves it.
	readonly toggle: (trigger: Element, selector: string) => void;
};

/**
 * The browser's full screen, for the viewer. Escape leaves it as the browser always does; the
 * state follows the browser, whichever way it is left.
 */
export function useFullscreen(): Fullscreen {
	const [isFullscreen, setIsFullscreen] = useState(() => document.fullscreenElement !== null);

	useEffect(() => {
		function handleChange(): void {
			setIsFullscreen(document.fullscreenElement !== null);
		}

		document.addEventListener('fullscreenchange', handleChange);

		return () => document.removeEventListener('fullscreenchange', handleChange);
	}, []);

	function toggle(trigger: Element, selector: string): void {
		if (document.fullscreenElement !== null) {
			void document.exitFullscreen();

			return;
		}

		// Refused (no permission, or no support): the viewer just stays as it is.
		void trigger
			.closest(selector)
			?.requestFullscreen()
			.catch(() => undefined);
	}

	return { isFullscreen, isSupported: document.fullscreenEnabled, toggle };
}
