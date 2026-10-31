import { useCallback } from 'react';

// The room the dock takes in the bottom right corner, read by the toasts and the selection bar to
// sit above it (toasts.css, selection.css).
const DOCK_SPACE_PROPERTY = '--upload-dock-space';
// The gap between the dock and what sits above it.
const DOCK_GAP_PX = 12;

/**
 * A ref for the dock that keeps `--upload-dock-space` on the page in step with the dock's height,
 * and takes it away when the dock goes.
 */
export function useDockSpace(): (element: HTMLElement | null) => (() => void) | undefined {
	return useCallback((element: HTMLElement | null) => {
		if (element === null) {
			return undefined;
		}

		const root = document.documentElement;
		const dock = element;

		function publish(): void {
			root.style.setProperty(DOCK_SPACE_PROPERTY, `${String(dock.offsetHeight + DOCK_GAP_PX)}px`);
		}

		const observer = new ResizeObserver(publish);

		publish();
		observer.observe(element);

		return () => {
			observer.disconnect();
			root.style.removeProperty(DOCK_SPACE_PROPERTY);
		};
	}, []);
}
