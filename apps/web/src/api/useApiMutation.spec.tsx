import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { nodeIdSchema } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { whenNoPendingChanges } from '@/api/pendingChanges';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useApiMutation, type ApiMutationOptions, type FailureDisplay } from '@/api/useApiMutation';
import { ToastContext, type ToastApi } from '@/components/toast/toastContext';
import { starred, updateNodes } from '@/domain/drive/cachePatch';
import { folder, ROOT_FOLDER_ID } from '@/test/mockApi';

const WATCHED_KEY = ['watched'];
const LISTING_KEY = [...QUERY_KEYS.folders, 'listing'];
const TRIP = folder('01900000-0000-7000-8000-000000000030', ROOT_FOLDER_ID, 'Viagem');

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

	return renderHook(() => useApiMutation({ call, invalidates: [WATCHED_KEY], failureDisplay }), {
		wrapper: setup.wrapper,
	});
}

function renderOptimistic(answer: Promise<ApiResult<string>>, setup: Harness) {
	const options: ApiMutationOptions<undefined, string> = {
		call: () => answer,
		invalidates: [QUERY_KEYS.folders],
		failureDisplay: 'toast',
		optimistic: () => updateNodes(new Set([nodeIdSchema.parse(TRIP.id)]), starred(true)),
	};

	setup.queryClient.setQueryData(LISTING_KEY, { items: [TRIP] });

	return renderHook(() => useApiMutation(options), { wrapper: setup.wrapper });
}

describe('useApiMutation', () => {
	it('shows an optimistic change on the drive at once, before the API answers', async () => {
		const setup = harness();
		const { promise, resolve } = Promise.withResolvers<ApiResult<string>>();
		const { result } = renderOptimistic(promise, setup);
		let running: Promise<ApiResult<string>> = Promise.resolve({ ok: true, data: '' });

		act(() => {
			running = result.current.run(undefined);
		});

		await vi.waitFor(() =>
			expect(setup.queryClient.getQueryData(LISTING_KEY)).toEqual({ items: [{ ...TRIP, isStarred: true }] }),
		);

		resolve({ ok: true, data: 'done' });
		await act(() => running);

		expect(setup.queryClient.getQueryData(LISTING_KEY)).toEqual({ items: [{ ...TRIP, isStarred: true }] });
	});

	it('takes an optimistic change back, with the drive fetched again, when the API refused it', async () => {
		const setup = harness();
		const invalidate = vi.spyOn(setup.queryClient, 'invalidateQueries');
		const { result } = renderOptimistic(Promise.resolve({ ok: false, error: 'not_found' }), setup);

		await act(() => result.current.run(undefined));

		expect(invalidate).toHaveBeenCalledWith({ queryKey: QUERY_KEYS.folders });
		expect(setup.toasts.showToast).toHaveBeenCalledWith(expect.objectContaining({ tone: 'error' }));
	});

	it('counts the change as on its way until the API answers', async () => {
		const setup = harness();
		const { promise, resolve } = Promise.withResolvers<ApiResult<string>>();
		const { result } = renderOptimistic(promise, setup);
		let isSettled = false;
		let running: Promise<ApiResult<string>> = Promise.resolve({ ok: true, data: '' });

		act(() => {
			running = result.current.run(undefined);
		});
		await vi.waitFor(() =>
			expect(setup.queryClient.getQueryData(LISTING_KEY)).toEqual({ items: [{ ...TRIP, isStarred: true }] }),
		);
		void whenNoPendingChanges().then(() => (isSettled = true));
		await Promise.resolve();

		expect(isSettled).toBe(false);

		resolve({ ok: true, data: 'done' });
		await act(() => running);

		expect(isSettled).toBe(true);
	});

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

	it('refuses a second run while the first is on its way: one request, one outcome', async () => {
		const setup = harness();
		let finish: (result: ApiResult<string>) => void = () => undefined;
		const call = vi.fn(() => new Promise<ApiResult<string>>((resolve) => (finish = resolve)));
		const onResult = vi.fn();
		const options: ApiMutationOptions<undefined, string> = {
			call,
			invalidates: [WATCHED_KEY],
			failureDisplay: 'toast',
			onResult,
		};
		const { result } = renderHook(() => useApiMutation(options), { wrapper: setup.wrapper });

		let first: Promise<ApiResult<string>> = Promise.resolve({ ok: true, data: '' });
		let second: Promise<ApiResult<string>> = Promise.resolve({ ok: true, data: '' });

		act(() => {
			first = result.current.run(undefined);
			second = result.current.run(undefined);
		});
		await act(async () => {
			finish({ ok: true, data: 'done' });
			await Promise.all([first, second]);
		});

		expect(call).toHaveBeenCalledTimes(1);
		expect(await second).toEqual({ ok: true, data: 'done' });
		expect(onResult).toHaveBeenCalledTimes(1);
	});
});
