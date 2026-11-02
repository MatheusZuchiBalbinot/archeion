import { useQuery } from '@tanstack/react-query';

import type { StorageInsights } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { getStorageInsights } from '@/features/items/data/viewsApi';

export type StorageInsightsState = { status: 'loading' } | { status: 'failed'; retry: () => void } | { status: 'ready'; insights: StorageInsights };

/**
 * Where the space goes. Under the `folders` key, so trashing or moving a file from this page lists
 * it again without it.
 */
export function useStorageInsights(): StorageInsightsState {
	const query = useQuery({ queryKey: QUERY_KEYS.storage, queryFn: getStorageInsights });

	if (query.isPending) {
		return { status: 'loading' };
	}

	if (query.data?.ok !== true) {
		return { status: 'failed', retry: () => void query.refetch() };
	}

	return { status: 'ready', insights: query.data.data };
}
