import { useTranslation } from 'react-i18next';

import { MAX_BULK_ITEMS, type NodeDto } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { updateNode } from '@/api/drive/foldersApi';
import { restoreFromTrash, type RestoreOutcome } from '@/api/drive/trashApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useApiMutation, type ApiMutationOptions } from '@/api/useApiMutation';
import { useToast, type ToastAction } from '@/components/toast/toastContext';
import { API_ERROR_CODE, FAILURE_DISPLAY, STATUS } from '@/constants/archeion';
import { chunksOf } from '@/lib/chunksOf';

import { withLinksStayingEnded } from './endedLinks';

export type Undo = {
	// The toast action that brings these batches back from the trash.
	readonly undoTrash: (batchIds: ReadonlyArray<string>) => ToastAction;
	// The toast action that moves these items back to where they were.
	readonly undoMove: (nodes: ReadonlyArray<NodeDto>) => ToastAction;
	// The toast action that gives the item back the name it had (`node` as it was before).
	readonly undoRename: (node: NodeDto) => ToastAction;
};

// Whatever went back, the drive and the trash are listed again: part of a run may have gone.
const REFRESHED_EITHER_WAY = [QUERY_KEYS.folders, QUERY_KEYS.driveWide, QUERY_KEYS.trash];

/**
 * "Undo" for the toasts of trashing, moving and renaming. Undoing goes through the same endpoints as doing
 * (restore, move), so it follows the same rules; if something took the name meanwhile, it says so. A
 * second click while the first is on its way sends nothing more.
 */
export function useUndo(): Undo {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const label = t('toast.undo');

	function announce(result: ApiResult<null>): void {
		showToast(result.ok ? { tone: 'success', message: t('toast.undone') } : { tone: 'error', message: t('toast.undoFailed') });
	}

	function announceRestore(result: ApiResult<number>): void {
		if (!result.ok) {
			showToast({ tone: 'error', message: t('toast.undoFailed') });

			return;
		}

		showToast({ tone: 'success', message: withLinksStayingEnded(t('toast.undone'), result.data, t) });
	}

	function undoOptions<TInput, TData>(
		call: (input: TInput) => Promise<ApiResult<TData>>,
		onResult: (result: ApiResult<TData>) => void,
	): ApiMutationOptions<TInput, TData> {
		return { call, invalidates: [], invalidatesEitherWay: REFRESHED_EITHER_WAY, failureDisplay: FAILURE_DISPLAY.custom, onResult };
	}

	const restore = useApiMutation(undoOptions(restoreBatches, announceRestore));
	const moveBack = useApiMutation(undoOptions(moveNodesBack, announce));
	const renameBack = useApiMutation(undoOptions(renameNodeBack, announce));

	return {
		undoTrash: (batchIds) => ({ label, onAction: once(() => void restore.run(batchIds)) }),
		undoMove: (nodes) => ({ label, onAction: once(() => void moveBack.run(nodes)) }),
		undoRename: (node) => ({ label, onAction: once(() => void renameBack.run(node)) }),
	};
}

// A toast's Undo undoes once: its button stays clickable while the toast leaves, and a quick answer
// frees the mutation before a double click's second click lands.
function once(action: () => void): () => void {
	let hasRun = false;

	return () => {
		if (hasRun) {
			return;
		}

		hasRun = true;
		action();
	};
}

// In runs the API takes at once, as a long selection went to the trash. The answer is how many
// links the trash had ended in what came back.
async function restoreBatches(batchIds: ReadonlyArray<string>): Promise<ApiResult<number>> {
	let failure: ApiResult<number> | null = null;
	let revokedLinkCount = 0;

	for (const chunk of chunksOf(batchIds, MAX_BULK_ITEMS)) {
		const result = restoredOf(await restoreFromTrash({ items: chunk.map((batchId) => ({ batchId })) }));

		failure ??= result.ok ? null : result;
		revokedLinkCount += result.ok ? result.data : 0;
	}

	return failure ?? { ok: true, data: revokedLinkCount };
}

// A restore that met conflicts restored nothing: for an undo, that is a failure too.
function restoredOf(result: ApiResult<RestoreOutcome>): ApiResult<number> {
	if (!result.ok) {
		return result;
	}

	if (result.data.status !== STATUS.restored) {
		return { ok: false, error: API_ERROR_CODE.restore_conflict };
	}

	return { ok: true, data: result.data.revokedLinkCount };
}

async function moveNodesBack(nodes: ReadonlyArray<NodeDto>): Promise<ApiResult<null>> {
	let failure: ApiResult<null> | null = null;

	for (const node of nodes) {
		// The root has nowhere to go back to; it never moves, so it never comes here.
		if (node.parentId === null) {
			failure ??= { ok: false, error: API_ERROR_CODE.root_folder_immutable };

			continue;
		}

		const result = await updateNode(node.id, { parentId: node.parentId });

		failure ??= result.ok ? null : result;
	}

	return failure ?? { ok: true, data: null };
}

async function renameNodeBack(node: NodeDto): Promise<ApiResult<null>> {
	const result = await updateNode(node.id, { name: node.name });

	return result.ok ? { ok: true, data: null } : result;
}
