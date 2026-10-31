import { useEffect, useLayoutEffect, useRef } from 'react';

// A deliberate sideways move: longer than a tap's wobble, and more across than up or down.
const MIN_SWIPE_PX = 48;
const ZOOMED_SELECTOR = '[data-zoomed]';

/**
 * A finger (or pointer) swiped across the file goes to the previous or the next one, as photo
 * viewers do. Only on the stage, so the toolbar and the editor keep their own gestures.
 */
export function useSwipe(stageSelector: string, onPrevious: () => void, onNext: () => void): void {
	const handlersRef = useRef({ onPrevious, onNext });

	useLayoutEffect(() => {
		handlersRef.current = { onPrevious, onNext };
	}, [onPrevious, onNext]);

	useEffect(() => {
		let start: { readonly x: number; readonly y: number } | null = null;

		function handleDown(event: PointerEvent): void {
			const target = event.target instanceof Element ? event.target : null;
			// A zoomed photo is dragged to look around it, not swiped to the next one.
			const isSwipeable = target?.closest(stageSelector) !== null && target?.closest(ZOOMED_SELECTOR) === null;

			start = isSwipeable ? { x: event.clientX, y: event.clientY } : null;
		}

		function handleUp(event: PointerEvent): void {
			if (start === null) {
				return;
			}

			const dx = event.clientX - start.x;
			const dy = event.clientY - start.y;
			const isSwipe = Math.abs(dx) >= MIN_SWIPE_PX && Math.abs(dx) > Math.abs(dy);

			start = null;

			if (!isSwipe) {
				return;
			}

			if (dx > 0) {
				handlersRef.current.onPrevious();

				return;
			}

			handlersRef.current.onNext();
		}

		document.addEventListener('pointerdown', handleDown);
		document.addEventListener('pointerup', handleUp);

		return () => {
			document.removeEventListener('pointerdown', handleDown);
			document.removeEventListener('pointerup', handleUp);
		};
	}, [stageSelector]);
}
