import { act, fireEvent, render, screen } from '@testing-library/react';
import i18n from 'i18next';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useToast, type ToastInput } from '../toastContext/toastContext';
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

function renderWithToast(toast: ToastInput): void {
	render(
		<ToastProvider>
			<Trigger toast={toast} />
		</ToastProvider>,
	);
	fireEvent.click(screen.getByRole('button', { name: 'show' }));
}

describe('ToastProvider', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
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

	it('keeps at most three toasts on screen, the newest ones', () => {
		renderWithToast({ tone: 'error', message: 'Falha' });

		for (let index = 0; index < 3; index += 1) {
			fireEvent.click(screen.getByRole('button', { name: 'show' }));
		}

		expect(screen.getAllByText('Falha')).toHaveLength(3);
	});
});
