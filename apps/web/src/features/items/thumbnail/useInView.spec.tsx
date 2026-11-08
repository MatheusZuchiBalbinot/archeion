import { act, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useInView } from './useInView';

type ObserverCallback = (entries: ReadonlyArray<Pick<IntersectionObserverEntry, 'isIntersecting'>>) => void;

function Frame(): ReactElement {
	const [ref, isInView] = useInView<HTMLSpanElement>();

	return <span ref={ref}>{isInView ? 'in view' : 'waiting'}</span>;
}

describe('useInView', () => {
	let notify: ObserverCallback = () => undefined;

	beforeEach(() => {
		vi.useFakeTimers();

		class FakeIntersectionObserver {
			constructor(callback: ObserverCallback) {
				notify = callback;
			}

			observe(): void {
				// The test calls `notify` itself.
			}

			disconnect(): void {
				// Nothing to let go of.
			}
		}

		vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('counts an element that stays near the screen for a moment', () => {
		render(<Frame />);
		act(() => notify([{ isIntersecting: true }]));
		act(() => {
			vi.advanceTimersByTime(200);
		});

		expect(screen.getByText('in view')).toBeDefined();
	});

	// A thumbnail that only flashes by in a fast scroll asks for nothing.
	it('does not count an element that leaves before the moment passes', () => {
		render(<Frame />);
		act(() => notify([{ isIntersecting: true }]));
		act(() => {
			vi.advanceTimersByTime(50);
		});
		act(() => notify([{ isIntersecting: false }]));
		act(() => {
			vi.advanceTimersByTime(500);
		});

		expect(screen.getByText('waiting')).toBeDefined();
	});
});
