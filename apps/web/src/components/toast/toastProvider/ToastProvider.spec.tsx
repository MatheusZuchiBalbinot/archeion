import { act, fireEvent, render, screen } from '@testing-library/react';
import i18n from 'i18next';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useToast, type ToastInput } from '../toastContext';
import ToastProvider from './ToastProvider';

const SUCCESS_DURATION_MS = 6000;
const TOAST_EXIT_MS = 240;

function Trigger({ toast }: { readonly toast: ToastInput }): ReactElement {
	const { showToast } = useToast();

	return (
		<button type="button" onClick={() => showToast(toast)}>
			show
		</button>
	);
}

function renderWithToast(toast: ToastInput): ReturnType<typeof render> {
	const rendered = render(
		<ToastProvider>
			<Trigger toast={toast} />
		</ToastProvider>,
	);

	fireEvent.click(screen.getByRole('button', { name: 'show' }));

	return rendered;
}

describe('ToastProvider', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	// The page reads it to keep its foot clear: focus and scrolling stop above the toasts (WCAG 2.4.11).
	it('tells the page how much of its foot the toasts cover, and stops when they go', () => {
		const toastHeightPx = 80;
		const gapPx = 12;

		vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(toastHeightPx);

		const { unmount } = renderWithToast({ tone: 'success', message: 'Pasta criada.' });

		expect(document.documentElement.style.getPropertyValue('--toast-space')).toBe(`${String(toastHeightPx + gapPx)}px`);

		unmount();

		expect(document.documentElement.style.getPropertyValue('--toast-space')).toBe('');
	});

	it('announces a success politely and lets it go after a while', async () => {
		renderWithToast({ tone: 'success', message: 'Pasta criada.' });

		expect(screen.getByRole('status').textContent).toContain('Pasta criada.');
		await act(() => vi.advanceTimersByTimeAsync(SUCCESS_DURATION_MS + TOAST_EXIT_MS));
		expect(screen.queryByText('Pasta criada.')).toBeNull();
	});

	it('announces an error as an alert and keeps it until it is closed', async () => {
		renderWithToast({ tone: 'error', message: 'Algo deu errado.' });

		await act(() => vi.advanceTimersByTimeAsync(SUCCESS_DURATION_MS * 10));
		expect(screen.getByRole('alert').textContent).toContain('Algo deu errado.');
		fireEvent.click(screen.getByRole('button', { name: i18n.t('toast.dismiss') }));
		await act(() => vi.advanceTimersByTimeAsync(TOAST_EXIT_MS));
		expect(screen.queryByText('Algo deu errado.')).toBeNull();
	});

	// A test file's page goes away right after its last test: a removal left waiting would then run
	// without a window and fail the whole run.
	it('leaves no removal waiting once it is gone', () => {
		const { unmount } = renderWithToast({ tone: 'error', message: 'Algo deu errado.' });

		fireEvent.click(screen.getByRole('button', { name: i18n.t('toast.dismiss') }));
		unmount();

		expect(vi.getTimerCount()).toBe(0);
	});

	it('offers Undo and a way to the place, keeps them until one is used, and runs only that one', async () => {
		const undo = vi.fn();
		const goTo = vi.fn();

		renderWithToast({
			tone: 'success',
			message: 'Movido.',
			actions: [
				{ label: 'Desfazer', onAction: undo },
				{ label: 'Ir para a pasta', onAction: goTo },
			],
		});
		await act(() => vi.advanceTimersByTimeAsync(SUCCESS_DURATION_MS * 2));

		expect(screen.getByRole('status').textContent).toContain('Movido.');
		fireEvent.click(screen.getByRole('button', { name: 'Ir para a pasta' }));
		await act(() => vi.advanceTimersByTimeAsync(TOAST_EXIT_MS));

		expect(goTo).toHaveBeenCalledOnce();
		expect(undo).not.toHaveBeenCalled();
		expect(screen.queryByText('Movido.')).toBeNull();
	});

	it('lets a toast that only offers a way to a place go after a while, but not while the pointer or the focus is on it', async () => {
		renderWithToast({
			tone: 'success',
			message: 'Pasta criada.',
			actions: [{ label: 'Abrir pasta', onAction: vi.fn(), isShortcut: true }],
		});

		const openFolder = screen.getByRole('button', { name: 'Abrir pasta' });

		fireEvent.focus(openFolder);
		await act(() => vi.advanceTimersByTimeAsync(SUCCESS_DURATION_MS * 2));
		expect(screen.getByText('Pasta criada.')).toBeDefined();

		fireEvent.blur(openFolder);
		fireEvent.mouseEnter(openFolder);
		await act(() => vi.advanceTimersByTimeAsync(SUCCESS_DURATION_MS * 2));
		expect(screen.getByText('Pasta criada.')).toBeDefined();

		fireEvent.mouseLeave(openFolder);
		await act(() => vi.advanceTimersByTimeAsync(SUCCESS_DURATION_MS + TOAST_EXIT_MS));
		expect(screen.queryByText('Pasta criada.')).toBeNull();
	});

	it('keeps at most three toasts on screen, the newest ones', () => {
		renderWithToast({ tone: 'error', message: 'Falha' });

		for (let index = 0; index < 3; index += 1) {
			fireEvent.click(screen.getByRole('button', { name: 'show' }));
		}

		expect(screen.getAllByText('Falha')).toHaveLength(3);
	});
});
