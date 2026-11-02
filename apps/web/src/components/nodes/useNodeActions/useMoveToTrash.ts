import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import type { NodeDto } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { QUERY_KEYS } from '@/api/queryKeys';
import { moveToTrash } from '@/api/trashApi';
import { useToast } from '@/components/toast/toastContext/toastContext';

import { useUndo } from '../useUndo/useUndo';

/**
 * Sends a node to the trash right away: nothing is lost, so there is no confirmation step, and
 * the toast says where it went.
 */
export function useMoveToTrash(): (node: NodeDto) => void {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const { showToast } = useToast();
	const undo = useUndo();

	async function trash(node: NodeDto): Promise<void> {
		const result = await moveToTrash(node.id);

		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });

			return;
		}

		await Promise.all([
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders }),
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trash }),
		]);
		showToast({ tone: 'success', message: t('trash.toasts.trashed', { name: node.name }), action: undo.undoTrash([result.data.batchId]) });
	}

	return (node) => void trash(node);
}
