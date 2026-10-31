import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Calls `onOutside` when a pointer goes down outside every one of the elements, while `isActive`.
 * More than one when a part lives elsewhere in the page, like a menu's panel in a portal.
 */
export function useOutsidePointerDown(insideRefs: ReadonlyArray<RefObject<HTMLElement | null>>, isActive: boolean, onOutside: () => void): void {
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
			const target = event.target instanceof Node ? event.target : null;
			const isInside = target !== null && insideRefs.some((ref) => ref.current?.contains(target) === true);

			if (isInside) {
				return;
			}

			onOutsideRef.current();
		}

		document.addEventListener('pointerdown', handlePointerDown);

		return () => document.removeEventListener('pointerdown', handlePointerDown);
	}, [insideRefs, isActive]);
}
