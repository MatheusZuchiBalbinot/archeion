import { useEffect } from 'react';

import { KEY } from '@/constants/archeion';
import { useLatest } from '@/hooks/useLatest';

/**
 * The left and right arrows, anywhere on the page, while the component is mounted: the preview is
 * modal, so nothing else gets the keys. A field that takes arrows keeps them.
 */
export function useArrowKeys(onPrevious: () => void, onNext: () => void): void {
	const handlersRef = useLatest({ onPrevious, onNext });

	useEffect(() => {
		function handleKeyDown(event: KeyboardEvent): void {
			const isInField = event.target instanceof HTMLElement && event.target.closest('input, textarea, select') !== null;

			if (isInField) {
				return;
			}

			if (event.key === KEY.arrowLeft) {
				handlersRef.current.onPrevious();
			}

			if (event.key === KEY.arrowRight) {
				handlersRef.current.onNext();
			}
		}

		document.addEventListener('keydown', handleKeyDown);

		return () => document.removeEventListener('keydown', handleKeyDown);
	}, [handlersRef]);
}
