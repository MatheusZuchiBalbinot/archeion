import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import TooltipLayer from './TooltipLayer';

const SHOW_DELAY_MS = 350;
const HIDE_GRACE_MS = 120;

function renderButtons(): void {
	render(
		<>
			<button type="button" aria-label="Favoritar" data-tooltip="Favoritar">
				★
			</button>
			<button type="button" aria-label="Ações" data-tooltip="Ações" aria-expanded="true">
				⋯
			</button>
			<TooltipLayer />
		</>,
	);
}

// The tooltip is hidden from screen readers, so it is found by its words, not by a role.
function shownTooltip(): string | null {
	return document.querySelector('[popover]')?.textContent || null;
}

describe('TooltipLayer', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('names a button after the pointer rests on it a moment, and lets it go after a short grace', async () => {
		renderButtons();

		const star = screen.getByRole('button', { name: 'Favoritar' });

		fireEvent.pointerOver(star);
		expect(shownTooltip()).toBeNull();
		await act(() => vi.advanceTimersByTimeAsync(SHOW_DELAY_MS));
		expect(shownTooltip()).toBe('Favoritar');

		fireEvent.pointerOver(document.body);
		await act(() => vi.advanceTimersByTimeAsync(HIDE_GRACE_MS));
		expect(shownTooltip()).toBeNull();
	});

	it('stays while the pointer moves onto the tooltip itself', async () => {
		renderButtons();
		fireEvent.pointerOver(screen.getByRole('button', { name: 'Favoritar' }));
		await act(() => vi.advanceTimersByTimeAsync(SHOW_DELAY_MS));

		const tooltip = document.querySelector('[popover]');

		fireEvent.pointerOver(tooltip ?? document.body);
		await act(() => vi.advanceTimersByTimeAsync(HIDE_GRACE_MS * 10));
		expect(shownTooltip()).toBe('Favoritar');
	});

	it('shows at once for the keyboard, and hides on Escape until the focus leaves', async () => {
		renderButtons();

		const star = screen.getByRole('button', { name: 'Favoritar' });

		act(() => star.focus());
		expect(shownTooltip()).toBe('Favoritar');

		fireEvent.keyDown(star, { key: 'Escape' });
		expect(shownTooltip()).toBeNull();
		fireEvent.pointerOver(star);
		await act(() => vi.advanceTimersByTimeAsync(SHOW_DELAY_MS));
		expect(shownTooltip()).toBeNull();

		act(() => star.blur());
		act(() => star.focus());
		expect(shownTooltip()).toBe('Favoritar');
	});

	it('says nothing over a button whose menu is open', async () => {
		renderButtons();
		fireEvent.pointerOver(screen.getByRole('button', { name: 'Ações' }));
		await act(() => vi.advanceTimersByTimeAsync(SHOW_DELAY_MS));
		expect(shownTooltip()).toBeNull();
	});
});
