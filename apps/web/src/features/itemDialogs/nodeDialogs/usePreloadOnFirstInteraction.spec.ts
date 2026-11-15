import { fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { usePreloadOnFirstInteraction } from './usePreloadOnFirstInteraction';

describe('usePreloadOnFirstInteraction', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('does not load while the page loads and goes idle', () => {
		const load = vi.fn(() => Promise.resolve());

		renderHook(() => usePreloadOnFirstInteraction(load));
		vi.runAllTimers();

		expect(load).not.toHaveBeenCalled();
	});

	it('loads the module once, at the first interaction', () => {
		const load = vi.fn(() => Promise.resolve());

		renderHook(() => usePreloadOnFirstInteraction(load));
		fireEvent.pointerMove(window);
		fireEvent.pointerDown(window);
		fireEvent.keyDown(window, { key: 'Enter' });

		expect(load).toHaveBeenCalledTimes(1);
	});

	it('loads the module at the first key, for whoever uses the keyboard', () => {
		const load = vi.fn(() => Promise.resolve());

		renderHook(() => usePreloadOnFirstInteraction(load));
		fireEvent.keyDown(window, { key: 'Tab' });

		expect(load).toHaveBeenCalledTimes(1);
	});

	it('does not load once the component is gone', () => {
		const load = vi.fn(() => Promise.resolve());
		const { unmount } = renderHook(() => usePreloadOnFirstInteraction(load));

		unmount();
		fireEvent.pointerDown(window);

		expect(load).not.toHaveBeenCalled();
	});
});
