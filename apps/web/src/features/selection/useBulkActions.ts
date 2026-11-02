import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import type { NodeDto } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useToast, type ToastAction } from '@/components/toast/toastContext';
import { updateNode } from '@/features/items/data/foldersApi';
import { moveToTrash } from '@/features/items/data/trashApi';
import { useUndo } from '@/features/items/data/useUndo';
import { setStarred } from '@/features/items/data/viewsApi';

export type BulkActions = {
	readonly starAll: (nodes: ReadonlyArray<NodeDto>) => Promise<void>;
	readonly trashAll: (nodes: ReadonlyArray<NodeDto>) => Promise<void>;
	readonly moveAll: (nodes: ReadonlyArray<NodeDto>, destinationId: string) => Promise<void>;
};

type BulkOutcome<TData> = {
	readonly done: ReadonlyArray<{ readonly node: NodeDto; readonly data: TData }>;
	readonly failed: number;
};

type SuccessKey = 'bulk.toasts.starred' | 'bulk.toasts.unstarred' | 'bulk.toasts.trashed' | 'bulk.toasts.moved';

/**
 * Actions on several selected items: one request per item, one after the other (the API takes the
 * owner's lock for each), then one refresh and one toast that says how many worked and how many
 * did not, with "Undo" where there is a way back.
 */
export function useBulkActions(): BulkActions {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const { showToast } = useToast();
	const undo = useUndo();

	async function runEach<TData>(nodes: ReadonlyArray<NodeDto>, request: (node: NodeDto) => Promise<ApiResult<TData>>): Promise<BulkOutcome<TData>> {
		const done: Array<{ node: NodeDto; data: TData }> = [];

		for (const node of nodes) {
			const result = await request(node);

			if (result.ok) {
				done.push({ node, data: result.data });
			}
		}

		await Promise.all([
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders }),
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trash }),
		]);

		return { done, failed: nodes.length - done.length };
	}

	function report(outcome: BulkOutcome<unknown>, successKey: SuccessKey, action?: ToastAction): void {
		if (outcome.done.length > 0) {
			showToast({ tone: 'success', message: t(successKey, { count: outcome.done.length }), action });
		}

		if (outcome.failed > 0) {
			showToast({ tone: 'error', message: t('bulk.toasts.failed', { count: outcome.failed }) });
		}
	}

	// Stars them all, unless they all are favorites already: then it takes the stars away.
	async function starAll(nodes: ReadonlyArray<NodeDto>): Promise<void> {
		const isUnstarring = nodes.every((node) => node.isStarred);
		const outcome = await runEach(nodes, (node) => setStarred(node.id, !isUnstarring));

		report(outcome, isUnstarring ? 'bulk.toasts.unstarred' : 'bulk.toasts.starred');
	}

	async function trashAll(nodes: ReadonlyArray<NodeDto>): Promise<void> {
		const outcome = await runEach(nodes, (node) => moveToTrash(node.id));

		report(outcome, 'bulk.toasts.trashed', undo.undoTrash(outcome.done.map((item) => item.data.batchId)));
	}

	async function moveAll(nodes: ReadonlyArray<NodeDto>, destinationId: string): Promise<void> {
		const outcome = await runEach(nodes, (node) => updateNode(node.id, { parentId: destinationId }));

		// The items as they were before the move: their old folder is where "Undo" sends them.
		report(outcome, 'bulk.toasts.moved', undo.undoMove(outcome.done.map((item) => item.node)));
	}

	return { starAll, trashAll, moveAll };
}
