import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { QUERY_KEYS } from '@/api/queryKeys';

// Each refresh asks again for every list on the screen (the folder, its path, the usage) and cancels
// the one still on its way: a hundred small files landing one after another would ask a hundred
// times. While they land, the drive refreshes at most once in this long.
export const DRIVE_REFRESH_INTERVAL_MS = 1000;

/**
 * Shows the drive as it is after a file arrives: at once for a file on its own, and for a batch at
 * most once per interval, with a last refresh at its end for what landed in between.
 */
export function useDriveRefresh(): () => void {
	const queryClient = useQueryClient();
	const lastRefreshRef = useRef(Number.NEGATIVE_INFINITY);
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		return () => {
			if (timerRef.current !== null) {
				clearTimeout(timerRef.current);
			}
		};
	}, []);

	function refresh(): void {
		timerRef.current = null;
		lastRefreshRef.current = performance.now();
		void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });
	}

	function refreshSoon(): void {
		// The refresh already set for the end of the interval shows this file too.
		if (timerRef.current !== null) {
			return;
		}

		const wait = lastRefreshRef.current + DRIVE_REFRESH_INTERVAL_MS - performance.now();

		if (wait <= 0) {
			refresh();

			return;
		}

		timerRef.current = setTimeout(refresh, wait);
	}

	return refreshSoon;
}
