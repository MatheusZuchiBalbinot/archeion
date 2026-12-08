import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import type { NodeDto } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { setStarred } from '@/api/drive/viewsApi';
import { patchDriveAtOnce } from '@/api/patchDriveAtOnce';
import { trackPendingChange } from '@/api/pendingChanges';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useToast } from '@/components/toast/toastContext';
import { starred, updateNodes } from '@/domain/drive/cachePatch';

/**
 * Stars an item that is not a favorite and unstars one that is. The star changes at once, before the
 * API answers; a failure takes it back with a toast. Not a `useApiMutation`: that one sends a single
 * change at a time, and stars on several rows go one after another.
 */
export function useStarToggle(): (node: NodeDto) => void {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const { showToast } = useToast();

	async function toggle(node: NodeDto): Promise<void> {
		const isStarred = !node.isStarred;

		await patchDriveAtOnce(queryClient, updateNodes(new Set([node.id]), starred(isStarred)));

		const result = await trackPendingChange(setStarred(node.id, isStarred));

		// Either way: the favorites list gains or loses the item, and a failure takes the star back.
		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });

		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });
		}
	}

	return (node) => void toggle(node);
}
