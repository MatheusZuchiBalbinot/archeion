import { useEffect, useLayoutEffect, useRef } from 'react';

// Long enough to look at a photo, short enough to keep moving.
export const SLIDE_INTERVAL_MS = 4000;

/**
 * Calls `onNext` every few seconds while `isPlaying`. The interval restarts whenever the slide
 * changes by hand, so a photo picked with the arrows gets its full time too.
 */
export function useSlideshow(isPlaying: boolean, slideKey: string, onNext: () => void): void {
	const onNextRef = useRef(onNext);

	useLayoutEffect(() => {
		onNextRef.current = onNext;
	}, [onNext]);

	useEffect(() => {
		if (!isPlaying) {
			return;
		}

		const timer = setTimeout(() => onNextRef.current(), SLIDE_INTERVAL_MS);

		return () => clearTimeout(timer);
	}, [isPlaying, slideKey]);
}
