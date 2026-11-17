import { useCallback } from 'react';

/**
 * A ref callback that keeps a CSS property on the page in step with the element's height, plus
 * `gapPx` while it has any, and takes it away when the element goes. What floats over the bottom of
 * the page (the uploads dock, the toasts) tells everything else how much of it is covered.
 */
export function useHeightProperty(property: string, gapPx: number): (element: HTMLElement | null) => (() => void) | undefined {
	return useCallback(
		(element: HTMLElement | null) => {
			if (element === null) {
				return undefined;
			}

			const root = document.documentElement;
			const measured = element;

			function publish(): void {
				const height = measured.offsetHeight;

				if (height === 0) {
					root.style.removeProperty(property);

					return;
				}

				root.style.setProperty(property, `${String(height + gapPx)}px`);
			}

			const observer = new ResizeObserver(publish);

			publish();
			observer.observe(element);

			return () => {
				observer.disconnect();
				root.style.removeProperty(property);
			};
		},
		[property, gapPx],
	);
}
