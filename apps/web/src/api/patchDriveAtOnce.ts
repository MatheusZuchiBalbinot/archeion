import type { QueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/api/queryKeys';
import type { CachePatch } from '@/domain/drive/cachePatch';

/**
 * Shows a change on every query of the drive before the API answers. A fetch under way would land
 * the drive as it was over the change, so it is cancelled first; the refresh after the answer runs
 * it again.
 */
export async function patchDriveAtOnce(queryClient: QueryClient, patch: CachePatch): Promise<void> {
	await queryClient.cancelQueries({ queryKey: QUERY_KEYS.folders });
	queryClient.setQueriesData({ queryKey: QUERY_KEYS.folders }, patch);
}
