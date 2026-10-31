import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SLIDE_INTERVAL_MS, useSlideshow } from './useSlideshow';

describe('useSlideshow', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('moves on after the interval while playing, and gives a slide changed by hand its full time', () => {
		const onNext = vi.fn();
		const { rerender } = renderHook(({ isPlaying, slide }) => useSlideshow(isPlaying, slide, onNext), {
			initialProps: { isPlaying: true, slide: '0' },
		});

		vi.advanceTimersByTime(SLIDE_INTERVAL_MS - 1);
		rerender({ isPlaying: true, slide: '1' });
		vi.advanceTimersByTime(SLIDE_INTERVAL_MS - 1);

		expect(onNext).not.toHaveBeenCalled();

		vi.advanceTimersByTime(1);

		expect(onNext).toHaveBeenCalledTimes(1);

		rerender({ isPlaying: false, slide: '2' });
		vi.advanceTimersByTime(SLIDE_INTERVAL_MS * 2);

		expect(onNext).toHaveBeenCalledTimes(1);
	});
});
