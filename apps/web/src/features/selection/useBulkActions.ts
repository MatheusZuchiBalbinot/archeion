import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import type { NodeDto } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { describeApiError } from '@/api/describeApiError';
import { moveNodes } from '@/api/drive/foldersApi';
import { moveManyToTrash } from '@/api/drive/trashApi';
import { setStarred } from '@/api/drive/viewsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useToast, type ToastAction } from '@/components/toast/toastContext';
import { useGoTo } from '@/features/items/data/useGoTo';
import { useUndo } from '@/features/items/data/useUndo';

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
 * Actions on several selected items, then one refresh and one toast that says how many worked and
 * how many did not, with "Undo" where there is a way back. Moving and trashing are one request each,
 * all or none; starring goes item by item.
 */
export function useBulkActions(): BulkActions {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const { showToast } = useToast();
	const undo = useUndo();
	const goTo = useGoTo();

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

	function report(outcome: BulkOutcome<unknown>, successKey: SuccessKey, actions: ReadonlyArray<ToastAction> = []): void {
		if (outcome.done.length > 0) {
			showToast({ tone: 'success', message: t(successKey, { count: outcome.done.length }), actions });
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

	async function runAll<TData>(request: Promise<ApiResult<TData>>): Promise<ApiResult<TData>> {
		const result = await request;

		await Promise.all([
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders }),
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trash }),
		]);

		// All or none: the error says why none went (a name taken there, an item gone).
		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });
		}

		return result;
	}

	async function trashAll(nodes: ReadonlyArray<NodeDto>): Promise<void> {
		const nodeIds = nodes.map((node) => node.id);
		const result = await runAll(moveManyToTrash(nodeIds));

		if (result.ok) {
			const outcome = { done: nodes.map((node) => ({ node, data: null })), failed: 0 };

			report(outcome, 'bulk.toasts.trashed', [undo.undoTrash(result.data.batchIds)]);
		}
	}

	async function moveAll(nodes: ReadonlyArray<NodeDto>, destinationId: string): Promise<void> {
		const nodeIds = nodes.map((node) => node.id);
		const result = await runAll(moveNodes({ nodeIds, parentId: destinationId }));

		if (result.ok) {
			const outcome = { done: nodes.map((node) => ({ node, data: null })), failed: 0 };

			// The items as they were before the move: their old folder is where "Undo" sends them.
			report(outcome, 'bulk.toasts.moved', [undo.undoMove(nodes), goTo.toLocation(destinationId)]);
		}
	}

	return { starAll, trashAll, moveAll };
}
