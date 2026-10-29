import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Calls `onOutside` when a pointer goes down outside the container, while `isActive`.
 */
export function useOutsidePointerDown(containerRef: RefObject<HTMLElement | null>, isActive: boolean, onOutside: () => void): void {
	const onOutsideRef = useRef(onOutside);

	// The latest callback without re-subscribing on every render.
	useLayoutEffect(() => {
		onOutsideRef.current = onOutside;
	}, [onOutside]);

	useEffect(() => {
		if (!isActive) {
			return;
		}

		function handlePointerDown(event: PointerEvent): void {
			const isInside = event.target instanceof Node && containerRef.current?.contains(event.target) === true;

			if (isInside) {
				return;
			}

			onOutsideRef.current();
		}

		document.addEventListener('pointerdown', handlePointerDown);

		return () => document.removeEventListener('pointerdown', handlePointerDown);
	}, [containerRef, isActive]);
}
