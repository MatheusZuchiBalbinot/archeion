import { useQuery } from '@tanstack/react-query';

import type { StorageInsights } from '@archeion/shared';

import { storageInsightsQuery } from '@/api/drive/viewsApi';

export type StorageInsightsState = { status: 'loading' } | { status: 'failed'; retry: () => void } | { status: 'ready'; insights: StorageInsights };

/**
 * Where the space goes. Under the `driveWide` key, so trashing or moving a file from this page lists
 * it again without it.
 */
export function useStorageInsights(): StorageInsightsState {
	const query = useQuery(storageInsightsQuery);

	if (query.isPending) {
		return { status: 'loading' };
	}

	if (query.data?.ok !== true) {
		return { status: 'failed', retry: () => void query.refetch() };
	}

	return { status: 'ready', insights: query.data.data };
}
