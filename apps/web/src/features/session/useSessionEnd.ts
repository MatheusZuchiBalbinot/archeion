import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { API_PATHS } from '@archeion/shared';

import { onUnauthorized } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';

/**
 * A session that ends while the app is open (it expired, or was ended from another device) shows on
 * the next request of any screen: the person is asked again who they are, and the session guard
 * takes them to the sign-in page, instead of every screen failing on its own.
 */
export function useSessionEnd(): void {
	const queryClient = useQueryClient();

	useEffect(() => {
		function handleUnauthorized(path: string): void {
			const me: unknown = queryClient.getQueryData(QUERY_KEYS.me);
			const wasSignedIn = typeof me === 'object' && me !== null && 'ok' in me && me.ok === true;
			// The answer of /api/me itself is what the guard reads; asking for it again on it would loop.
			const shouldAskAgain = wasSignedIn && path !== API_PATHS.me;

			if (shouldAskAgain) {
				void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.me });
			}
		}

		return onUnauthorized(handleUnauthorized);
	}, [queryClient]);
}
