import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import type { NodeDto } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { QUERY_KEYS } from '@/api/queryKeys';
import { setStarred } from '@/api/viewsApi';
import { useToast } from '@/components/toast/toastContext/toastContext';

/**
 * Stars an item that is not a favorite and unstars one that is. The star next to the name says it
 * worked, so only a failure gets a toast.
 */
export function useStarToggle(): (node: NodeDto) => void {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const { showToast } = useToast();

	async function toggle(node: NodeDto): Promise<void> {
		const result = await setStarred(node.id, !node.isStarred);

		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });

			return;
		}

		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });
	}

	return (node) => void toggle(node);
}
