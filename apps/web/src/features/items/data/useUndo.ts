import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import type { NodeDto } from '@archeion/shared';

import { updateNode } from '@/api/drive/foldersApi';
import { restoreFromTrash } from '@/api/drive/trashApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useToast, type ToastAction } from '@/components/toast/toastContext';
import { STATUS } from '@/constants/archeion';

export type Undo = {
	// The toast action that brings these batches back from the trash.
	readonly undoTrash: (batchIds: ReadonlyArray<string>) => ToastAction;
	// The toast action that moves these items back to where they were.
	readonly undoMove: (nodes: ReadonlyArray<NodeDto>) => ToastAction;
	// The toast action that gives the item back the name it had (`node` as it was before).
	readonly undoRename: (node: NodeDto) => ToastAction;
};

/**
 * "Undo" for the toasts of trashing, moving and renaming. Undoing goes through the same endpoints as doing
 * (restore, move), so it follows the same rules; if something took the name meanwhile, it says so.
 */
export function useUndo(): Undo {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const { showToast } = useToast();
	const label = t('toast.undo');

	async function refresh(): Promise<void> {
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders }),
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trash }),
		]);
	}

	async function restore(batchIds: ReadonlyArray<string>): Promise<void> {
		const result = await restoreFromTrash({ items: batchIds.map((batchId) => ({ batchId })) });

		const isRestored = result.ok && result.data.status === STATUS.restored;

		await refresh();
		showToast(isRestored ? { tone: 'success', message: t('toast.undone') } : { tone: 'error', message: t('toast.undoFailed') });
	}

	async function moveBack(nodes: ReadonlyArray<NodeDto>): Promise<void> {
		let failed = 0;

		for (const node of nodes) {
			const result = node.parentId === null ? null : await updateNode(node.id, { parentId: node.parentId });

			failed += result?.ok === true ? 0 : 1;
		}

		await refresh();
		showToast(failed === 0 ? { tone: 'success', message: t('toast.undone') } : { tone: 'error', message: t('toast.undoFailed') });
	}

	async function renameBack(node: NodeDto): Promise<void> {
		const result = await updateNode(node.id, { name: node.name });

		await refresh();
		showToast(result.ok ? { tone: 'success', message: t('toast.undone') } : { tone: 'error', message: t('toast.undoFailed') });
	}

	return {
		undoTrash: (batchIds) => ({ label, onAction: () => void restore(batchIds) }),
		undoMove: (nodes) => ({ label, onAction: () => void moveBack(nodes) }),
		undoRename: (node) => ({ label, onAction: () => void renameBack(node) }),
	};
}
