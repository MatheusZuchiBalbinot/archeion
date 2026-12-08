import { useTranslation } from 'react-i18next';

import { MAX_BULK_ITEMS, type NodeDto, type NodeId, type StarredNodesResponse, type TrashedNodesResponse } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { describeApiError } from '@/api/describeApiError';
import { moveNodes } from '@/api/drive/foldersApi';
import { moveManyToTrash } from '@/api/drive/trashApi';
import { setManyStarred } from '@/api/drive/viewsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useApiMutation, type ApiMutationOptions } from '@/api/useApiMutation';
import { useToast, type ToastAction } from '@/components/toast/toastContext';
import { FAILURE_DISPLAY } from '@/constants/archeion';
import { removeNodes, starred, updateNodes } from '@/domain/drive/cachePatch';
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
 * why the rest did not, with "Undo" where there is a way back. Stars and the trash show at once,
 * before the API answers: the refresh after it brings back whatever did not go. Each goes a request per run of as
 * many items as the API takes at once, each all or none. A second click while one is on its way
 * sends nothing more.
 */
export function useBulkActions(): BulkActions {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const undo = useUndo();
	const goTo = useGoTo();
	const starOptions: ApiMutationOptions<ReadonlyArray<NodeDto>, ChunkedOutcome<StarredNodesResponse>> = {
		call: starInChunks,
		invalidates: REFRESHED,
		failureDisplay: FAILURE_DISPLAY.custom,
		optimistic: (nodes) => updateNodes(idsOf(nodes), starred(!isUnstarringAll(nodes))),
		onResult: reportStars,
	};
	const trashOptions: ApiMutationOptions<ReadonlyArray<NodeDto>, ChunkedOutcome<TrashedNodesResponse>> = {
		call: trashInChunks,
		invalidates: REFRESHED,
		failureDisplay: FAILURE_DISPLAY.custom,
		optimistic: (nodes) => removeNodes(idsOf(nodes)),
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

	function report(done: number, successKey: SuccessKey, actions: ReadonlyArray<ToastAction> = []): void {
		if (done > 0) {
			showToast({ tone: 'success', message: t(successKey, { count: done }), actions });
		}
	}

	function reportFirstError(firstError: ApiErrorCode | null): void {
		if (firstError !== null) {
			showToast({ tone: 'error', message: describeApiError(firstError, t) });
		}
	}

	function reportStars(result: ApiResult<ChunkedOutcome<StarredNodesResponse>>, nodes: ReadonlyArray<NodeDto>): void {
		if (!result.ok) {
			return;
		}

		reportFirstError(result.data.firstError);
		report(result.data.done.length, isUnstarringAll(nodes) ? 'bulk.toasts.unstarred' : 'bulk.toasts.starred');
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
			report(done.length, 'bulk.toasts.moved', [undo.undoMove(done), goTo.toLocation(destinationId)]);
		}
	}

	return {
		starAll: async (nodes) => void (await star.run(nodes)),
		trashAll: async (nodes) => void (await trash.run(nodes)),
		moveAll: async (nodes, destinationId) => void (await move.run({ nodes, destinationId })),
	};
}

// Stars them all, unless they all are favorites already: then it takes the stars away.
function isUnstarringAll(nodes: ReadonlyArray<NodeDto>): boolean {
	return nodes.every((node) => node.isStarred);
}

function idsOf(nodes: ReadonlyArray<NodeDto>): ReadonlySet<NodeId> {
	return new Set(nodes.map((node) => node.id));
}

function starInChunks(nodes: ReadonlyArray<NodeDto>): Promise<ApiResult<ChunkedOutcome<StarredNodesResponse>>> {
	const isStarred = !isUnstarringAll(nodes);

	return runInChunks(nodes, (chunk) => setManyStarred({ nodeIds: chunk.map((node) => node.id), isStarred }));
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
