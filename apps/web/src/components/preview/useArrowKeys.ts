import { useEffect, useLayoutEffect, useRef } from 'react';

/**
 * The left and right arrows, anywhere on the page, while the component is mounted: the preview is
 * modal, so nothing else gets the keys. A field that takes arrows keeps them.
 */
export function useArrowKeys(onPrevious: () => void, onNext: () => void): void {
	const handlersRef = useRef({ onPrevious, onNext });

	useLayoutEffect(() => {
		handlersRef.current = { onPrevious, onNext };
	}, [onPrevious, onNext]);

	useEffect(() => {
		function handleKeyDown(event: KeyboardEvent): void {
			const isInField = event.target instanceof HTMLElement && event.target.closest('input, textarea, select') !== null;

			if (isInField) {
				return;
			}

			if (event.key === 'ArrowLeft') {
				handlersRef.current.onPrevious();
			}

			if (event.key === 'ArrowRight') {
				handlersRef.current.onNext();
			}
		}

		document.addEventListener('keydown', handleKeyDown);

		return () => document.removeEventListener('keydown', handleKeyDown);
	}, []);
}
