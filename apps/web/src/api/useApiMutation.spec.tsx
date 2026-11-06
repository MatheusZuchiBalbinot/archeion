import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { ApiResult } from '@/api/client';
import { useApiMutation, type FailureDisplay } from '@/api/useApiMutation';
import { ToastContext, type ToastApi } from '@/components/toast/toastContext';

const WATCHED_KEY = ['watched'];

type Harness = {
	readonly queryClient: QueryClient;
	readonly toasts: ToastApi;
	readonly wrapper: (props: { readonly children: ReactNode }) => ReactElement;
};

function harness(): Harness {
	const queryClient = new QueryClient();
	const toasts: ToastApi = { showToast: vi.fn() };

	function wrapper({ children }: { readonly children: ReactNode }): ReactElement {
		return (
			<QueryClientProvider client={queryClient}>
				<ToastContext.Provider value={toasts}>{children}</ToastContext.Provider>
			</QueryClientProvider>
		);
	}

	return { queryClient, toasts, wrapper };
}

function renderMutation(result: ApiResult<string>, failureDisplay: FailureDisplay, setup: Harness) {
	const call = (): Promise<ApiResult<string>> => Promise.resolve(result);

	return renderHook(() => useApiMutation({ call, invalidates: [WATCHED_KEY], failureDisplay }), { wrapper: setup.wrapper });
}

describe('useApiMutation', () => {
	it('fetches the declared queries again once the change worked, and goes back to idle', async () => {
		const setup = harness();
		const invalidate = vi.spyOn(setup.queryClient, 'invalidateQueries');
		const { result } = renderMutation({ ok: true, data: 'done' }, 'toast', setup);

		await act(() => result.current.run(undefined));

		expect(invalidate).toHaveBeenCalledWith({ queryKey: WATCHED_KEY });
		expect(result.current.state).toEqual({ status: 'idle' });
		expect(setup.toasts.showToast).not.toHaveBeenCalled();
	});

	it('keeps the failure code and announces it in a toast, without fetching anything again', async () => {
		const setup = harness();
		const invalidate = vi.spyOn(setup.queryClient, 'invalidateQueries');
		const { result } = renderMutation({ ok: false, error: 'not_found' }, 'toast', setup);

		await act(() => result.current.run(undefined));

		expect(result.current.state).toEqual({ status: 'failed', code: 'not_found' });
		expect(setup.toasts.showToast).toHaveBeenCalledWith(expect.objectContaining({ tone: 'error' }));
		expect(invalidate).not.toHaveBeenCalled();
	});

	it('leaves a failure shown next to the field out of the toasts', async () => {
		const setup = harness();
		const { result } = renderMutation({ ok: false, error: 'name_conflict' }, 'inline', setup);

		await act(() => result.current.run(undefined));

		expect(result.current.state).toEqual({ status: 'failed', code: 'name_conflict' });
		expect(setup.toasts.showToast).not.toHaveBeenCalled();

		act(() => result.current.reset());

		expect(result.current.state).toEqual({ status: 'idle' });
	});
});
