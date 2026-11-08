import { act, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useGroupWindow } from './useGroupWindow';

const GRID_HEIGHT = 480;

type ObserverCallback = (entries: ReadonlyArray<Pick<IntersectionObserverEntry, 'isIntersecting'>>) => void;

// A group as PhotoGroup draws it: the photos, or a place kept for them.
function Group(): ReactElement {
	const { sectionRef, gridRef, isShown, heldHeight } = useGroupWindow<HTMLElement, HTMLUListElement>();

	return (
		<section ref={sectionRef}>
			{isShown ? (
				<ul ref={gridRef} aria-label="photos">
					<li>praia.jpg</li>
				</ul>
			) : (
				<div role="presentation" data-height={heldHeight} />
			)}
		</section>
	);
}

describe('useGroupWindow', () => {
	let notify: ObserverCallback = () => undefined;

	beforeEach(() => {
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
		vi.spyOn(HTMLUListElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, GRID_HEIGHT));
	});

	it('draws a group it has not measured yet', () => {
		render(<Group />);

		expect(screen.getByRole('list', { name: 'photos' })).toBeDefined();
	});

	it('keeps the measured height in place of the photos while the group is far, and draws them again when it comes near', () => {
		render(<Group />);
		act(() => notify([{ isIntersecting: false }]));

		expect(screen.queryByRole('list', { name: 'photos' })).toBeNull();
		expect(screen.getByRole('presentation').dataset['height']).toBe(String(GRID_HEIGHT));

		act(() => notify([{ isIntersecting: true }]));

		expect(screen.getByRole('list', { name: 'photos' })).toBeDefined();
	});
});
