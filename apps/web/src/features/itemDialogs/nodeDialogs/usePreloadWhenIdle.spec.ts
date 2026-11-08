import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { usePreloadWhenIdle } from './usePreloadWhenIdle';

describe('usePreloadWhenIdle', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('loads the module once the page is idle, not while it renders', () => {
		const load = vi.fn(() => Promise.resolve());

		renderHook(() => usePreloadWhenIdle(load));

		expect(load).not.toHaveBeenCalled();

		vi.runAllTimers();

		expect(load).toHaveBeenCalledTimes(1);
	});

	it('does not load once the component is gone', () => {
		const load = vi.fn(() => Promise.resolve());
		const { unmount } = renderHook(() => usePreloadWhenIdle(load));

		unmount();
		vi.runAllTimers();

		expect(load).not.toHaveBeenCalled();
	});
});
