import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

import { QUERY_KEYS } from '@/api/queryKeys';

import { DRIVE_REFRESH_INTERVAL_MS, useDriveRefresh } from './useDriveRefresh';

const DRIVE = { queryKey: QUERY_KEYS.folders };

describe('useDriveRefresh', () => {
	let queryClient: QueryClient;
	let invalidate: MockInstance<QueryClient['invalidateQueries']>;

	beforeEach(() => {
		vi.useFakeTimers();
		queryClient = new QueryClient();
		invalidate = vi.spyOn(queryClient, 'invalidateQueries');
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	function wrapper({ children }: { readonly children: ReactNode }): ReactElement {
		return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
	}

	function renderRefresh() {
		return renderHook(() => useDriveRefresh(), { wrapper });
	}

	it('refreshes the drive at once for a file on its own', () => {
		const { result } = renderRefresh();

		result.current();

		expect(invalidate).toHaveBeenCalledExactlyOnceWith(DRIVE);
	});

	it('refreshes a batch once more at the end of the interval, for every file that landed in it', () => {
		const { result } = renderRefresh();

		result.current();
		vi.advanceTimersByTime(DRIVE_REFRESH_INTERVAL_MS / 4);
		result.current();
		result.current();
		result.current();

		expect(invalidate).toHaveBeenCalledTimes(1);

		vi.advanceTimersByTime(DRIVE_REFRESH_INTERVAL_MS);

		expect(invalidate).toHaveBeenCalledTimes(2);
		expect(invalidate).toHaveBeenLastCalledWith(DRIVE);
	});

	it('keeps to one refresh per interval while files go on landing', () => {
		const { result } = renderRefresh();
		const landings = 20;

		for (let landed = 0; landed < landings; landed++) {
			result.current();
			vi.advanceTimersByTime(DRIVE_REFRESH_INTERVAL_MS / 4);
		}

		vi.advanceTimersByTime(DRIVE_REFRESH_INTERVAL_MS);

		// 20 landings over five intervals: the first at once, then one per interval.
		expect(invalidate).toHaveBeenCalledTimes(landings / 4 + 1);
	});

	it('refreshes at once again for a file that lands after a quiet interval', () => {
		const { result } = renderRefresh();

		result.current();
		vi.advanceTimersByTime(DRIVE_REFRESH_INTERVAL_MS * 2);
		result.current();

		expect(invalidate).toHaveBeenCalledTimes(2);
	});

	it('drops the refresh still waiting when the uploads go away', () => {
		const { result, unmount } = renderRefresh();

		result.current();
		result.current();
		unmount();
		vi.advanceTimersByTime(DRIVE_REFRESH_INTERVAL_MS);

		expect(invalidate).toHaveBeenCalledTimes(1);
	});
});
