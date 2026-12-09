import { useTranslation } from 'react-i18next';

import type { NodeDto, TrashedNodeResponse } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { moveToTrash } from '@/api/drive/trashApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useApiMutation } from '@/api/useApiMutation';
import { useToast } from '@/components/toast/toastContext';
import { FAILURE_DISPLAY } from '@/constants/archeion';
import { removeNodes } from '@/domain/drive/cachePatch';

import { withLinksEnded } from '../data/endedLinks';
import { useUndo } from '../data/useUndo/useUndo';

/**
 * Nothing is lost, so there is no confirmation step, and the toast says where it went. It leaves the lists before the
 * API answers; a failure brings it back.
 */
export function useMoveToTrash(): (node: NodeDto) => void {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const undo = useUndo();
	const trash = useApiMutation({
		call: trashNode,
		invalidates: [QUERY_KEYS.folders, QUERY_KEYS.driveWide, QUERY_KEYS.trash],
		failureDisplay: FAILURE_DISPLAY.toast,
		optimistic: (node) => removeNodes(new Set([node.id])),
		onResult: announce,
	});

	function announce(result: ApiResult<TrashedNodeResponse>, node: NodeDto): void {
		if (!result.ok) {
			return;
		}

		const message = withLinksEnded(t('trash.toasts.trashed', { name: node.name }), result.data.revokedLinkCount, t);

		showToast({ tone: 'success', message, actions: [undo.undoTrash([result.data.batchId])] });
	}

	return (node) => void trash.run(node);
}

function trashNode(node: NodeDto): Promise<ApiResult<TrashedNodeResponse>> {
	return moveToTrash(node.id);
}
