import { useTranslation } from 'react-i18next';

import { MAX_BULK_ITEMS, type NodeDto, type TrashedNodesResponse } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { describeApiError } from '@/api/describeApiError';
import { moveNodes } from '@/api/drive/foldersApi';
import { moveManyToTrash } from '@/api/drive/trashApi';
import { setStarred } from '@/api/drive/viewsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useApiMutation, type ApiMutationOptions } from '@/api/useApiMutation';
import { useToast, type ToastAction } from '@/components/toast/toastContext';
import { FAILURE_DISPLAY } from '@/constants/archeion';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';
import { withLinksEnded } from '@/features/items/data/endedLinks';
import { useGoTo } from '@/features/items/data/useGoTo';
import { useUndo } from '@/features/items/data/useUndo';
import { chunksOf } from '@/lib/chunksOf';

export type BulkActions = {
	readonly starAll: (nodes: ReadonlyArray<NodeDto>) => Promise<void>;
	readonly trashAll: (nodes: ReadonlyArray<NodeDto>) => Promise<void>;
	readonly moveAll: (nodes: ReadonlyArray<NodeDto>, destinationId: string) => Promise<void>;
};

type StarOutcome = {
	readonly done: number;
	readonly failed: number;
	readonly isUnstarring: boolean;
};

// Each run is all or none: the first error says why some did not go (a name taken there, an item gone).
type ChunkedOutcome<TData> = {
	readonly done: ReadonlyArray<NodeDto>;
	readonly results: ReadonlyArray<TData>;
	readonly firstError: ApiErrorCode | null;
};

type MoveInput = {
	readonly nodes: ReadonlyArray<NodeDto>;
	readonly destinationId: string;
};

type MovedNodes = { readonly items: ReadonlyArray<NodeDto> };

type SuccessKey = 'bulk.toasts.starred' | 'bulk.toasts.unstarred' | 'bulk.toasts.moved';

// Whatever part of a run went, the drive and the trash are listed again.
const REFRESHED = [QUERY_KEYS.folders, QUERY_KEYS.driveWide, QUERY_KEYS.trash];

/**
 * Actions on several selected items, then one refresh and one toast that says how many worked and
 * how many did not, with "Undo" where there is a way back. Moving and trashing go a request per run
 * of as many items as the API takes at once, each all or none; starring goes item by item. A second
 * click while one is on its way sends nothing more.
 */
export function useBulkActions(): BulkActions {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const undo = useUndo();
	const goTo = useGoTo();
	const starOptions: ApiMutationOptions<ReadonlyArray<NodeDto>, StarOutcome> = {
		call: starEach,
		invalidates: REFRESHED,
		failureDisplay: FAILURE_DISPLAY.custom,
		onResult: reportStars,
	};
	const trashOptions: ApiMutationOptions<ReadonlyArray<NodeDto>, ChunkedOutcome<TrashedNodesResponse>> = {
		call: trashInChunks,
		invalidates: REFRESHED,
		failureDisplay: FAILURE_DISPLAY.custom,
		onResult: reportTrash,
	};
	const moveOptions: ApiMutationOptions<MoveInput, ChunkedOutcome<MovedNodes>> = {
		call: moveInChunks,
		invalidates: REFRESHED,
		failureDisplay: FAILURE_DISPLAY.custom,
		onResult: reportMove,
	};
	const star = useApiMutation(starOptions);
	const trash = useApiMutation(trashOptions);
	const move = useApiMutation(moveOptions);

	function report(done: number, failed: number, successKey: SuccessKey, actions: ReadonlyArray<ToastAction> = []): void {
		if (done > 0) {
			showToast({ tone: 'success', message: t(successKey, { count: done }), actions });
		}

		if (failed > 0) {
			showToast({ tone: 'error', message: t('bulk.toasts.failed', { count: failed }) });
		}
	}

	function reportFirstError(firstError: ApiErrorCode | null): void {
		if (firstError !== null) {
			showToast({ tone: 'error', message: describeApiError(firstError, t) });
		}
	}

	function reportStars(result: ApiResult<StarOutcome>): void {
		if (!result.ok) {
			return;
		}

		report(result.data.done, result.data.failed, result.data.isUnstarring ? 'bulk.toasts.unstarred' : 'bulk.toasts.starred');
	}

	function reportTrash(result: ApiResult<ChunkedOutcome<TrashedNodesResponse>>): void {
		if (!result.ok) {
			return;
		}

		const { done, results, firstError } = result.data;
		const batchIds = results.flatMap((trashed) => trashed.batchIds);
		const revokedLinkCount = results.reduce((sum, trashed) => sum + trashed.revokedLinkCount, 0);

		reportFirstError(firstError);

		if (done.length > 0) {
			const message = withLinksEnded(t('bulk.toasts.trashed', { count: done.length }), revokedLinkCount, t);

			showToast({ tone: 'success', message, actions: [undo.undoTrash(batchIds)] });
		}
	}

	function reportMove(result: ApiResult<ChunkedOutcome<MovedNodes>>, { destinationId }: MoveInput): void {
		if (!result.ok) {
			return;
		}

		const { done, firstError } = result.data;

		reportFirstError(firstError);

		if (done.length > 0) {
			// The items as they were before the move: their old folder is where "Undo" sends them.
			report(done.length, 0, 'bulk.toasts.moved', [undo.undoMove(done), goTo.toLocation(destinationId)]);
		}
	}

	return {
		starAll: async (nodes) => void (await star.run(nodes)),
		trashAll: async (nodes) => void (await trash.run(nodes)),
		moveAll: async (nodes, destinationId) => void (await move.run({ nodes, destinationId })),
	};
}

// Stars them all, unless they all are favorites already: then it takes the stars away.
async function starEach(nodes: ReadonlyArray<NodeDto>): Promise<ApiResult<StarOutcome>> {
	const isUnstarring = nodes.every((node) => node.isStarred);
	let done = 0;

	for (const node of nodes) {
		const result = await setStarred(node.id, !isUnstarring);

		done += result.ok ? 1 : 0;
	}

	return { ok: true, data: { done, failed: nodes.length - done, isUnstarring } };
}

function trashInChunks(nodes: ReadonlyArray<NodeDto>): Promise<ApiResult<ChunkedOutcome<TrashedNodesResponse>>> {
	return runInChunks(nodes, (chunk) => moveManyToTrash(chunk.map((node) => node.id)));
}

function moveInChunks({ nodes, destinationId }: MoveInput): Promise<ApiResult<ChunkedOutcome<MovedNodes>>> {
	return runInChunks(nodes, (chunk) => moveNodes({ nodeIds: chunk.map((node) => node.id), parentId: destinationId }));
}

// Always an answer: what went and the first reason something did not, for one toast each.
async function runInChunks<TData>(
	nodes: ReadonlyArray<NodeDto>,
	request: (chunk: ReadonlyArray<NodeDto>) => Promise<ApiResult<TData>>,
): Promise<ApiResult<ChunkedOutcome<TData>>> {
	const done: Array<NodeDto> = [];
	const results: Array<TData> = [];
	let firstError: ApiErrorCode | null = null;

	for (const chunk of chunksOf(nodes, MAX_BULK_ITEMS)) {
		const result = await request(chunk);

		if (!result.ok) {
			firstError ??= result.error;

			continue;
		}

		done.push(...chunk);
		results.push(result.data);
	}

	return { ok: true, data: { done, results, firstError } };
}
