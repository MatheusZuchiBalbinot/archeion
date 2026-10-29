import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import type { NodeDto } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { updateNode } from '@/api/foldersApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { moveToTrash } from '@/api/trashApi';
import { setStarred } from '@/api/viewsApi';
import { useToast } from '@/components/toast/toastContext';

export type BulkActions = {
	readonly starAll: (nodes: ReadonlyArray<NodeDto>) => Promise<void>;
	readonly trashAll: (nodes: ReadonlyArray<NodeDto>) => Promise<void>;
	readonly moveAll: (nodes: ReadonlyArray<NodeDto>, destinationId: string) => Promise<void>;
};

type BulkOutcome = {
	readonly done: number;
	readonly failed: number;
};

/**
 * Actions on several selected items: one request per item, one after the other (the API takes the
 * owner's lock for each), then one refresh and one toast that says how many worked and how many did not.
 */
export function useBulkActions(): BulkActions {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const { showToast } = useToast();

	async function runEach(nodes: ReadonlyArray<NodeDto>, request: (node: NodeDto) => Promise<ApiResult<unknown>>): Promise<BulkOutcome> {
		let done = 0;

		for (const node of nodes) {
			const result = await request(node);

			done += result.ok ? 1 : 0;
		}

		await Promise.all([
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders }),
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trash }),
		]);

		return { done, failed: nodes.length - done };
	}

	function report(
		outcome: BulkOutcome,
		successKey: 'bulk.toasts.starred' | 'bulk.toasts.unstarred' | 'bulk.toasts.trashed' | 'bulk.toasts.moved',
	): void {
		if (outcome.done > 0) {
			showToast({ tone: 'success', message: t(successKey, { count: outcome.done }) });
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
		report(await runEach(nodes, (node) => moveToTrash(node.id)), 'bulk.toasts.trashed');
	}

	async function moveAll(nodes: ReadonlyArray<NodeDto>, destinationId: string): Promise<void> {
		report(await runEach(nodes, (node) => updateNode(node.id, { parentId: destinationId })), 'bulk.toasts.moved');
	}

	return { starAll, trashAll, moveAll };
}
