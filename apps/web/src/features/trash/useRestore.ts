import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { NodeDto, RestoreConflict, RestoreResolution } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { restoreFromTrash, type RestoreOutcome } from '@/api/drive/trashApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useApiMutation, type ApiMutationOptions } from '@/api/useApiMutation';
import { useToast, type ToastAction } from '@/components/toast/toastContext';
import { FAILURE_DISPLAY, STATUS } from '@/constants/archeion';
import { withLinksStayingEnded } from '@/features/items/data/endedLinks';
import { useGoTo } from '@/features/items/data/useGoTo';

export type Resolutions = ReadonlyMap<string, RestoreResolution>;

export type RestoreControls = {
	readonly restore: (batchIds: ReadonlyArray<string>) => void;
	// What the conflict dialog shows; null when there is nothing to settle.
	readonly conflicts: ReadonlyArray<RestoreConflict> | null;
	readonly resolve: (resolutions: Resolutions) => void;
	readonly cancel: () => void;
};

type RestoreInput = {
	readonly batchIds: ReadonlyArray<string>;
	readonly resolutions: Resolutions;
};

// A restore waiting for the person to settle its conflicts; the choices made so far are kept.
type PendingRestore = {
	readonly batchIds: ReadonlyArray<string>;
	readonly resolutions: Resolutions;
	readonly conflicts: ReadonlyArray<RestoreConflict>;
};

/**
 * Restores trashed items. The API restores all of them or none, so on a conflict nothing changed
 * yet: the dialog asks what to do, and the same request goes again with the answers. A second click
 * while one is on its way sends nothing more.
 */
export function useRestore(): RestoreControls {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const goTo = useGoTo();
	const [pending, setPending] = useState<PendingRestore | null>(null);
	const restoreOptions: ApiMutationOptions<RestoreInput, RestoreOutcome> = {
		call: sendRestore,
		invalidates: [QUERY_KEYS.trash, QUERY_KEYS.folders, QUERY_KEYS.driveWide],
		failureDisplay: FAILURE_DISPLAY.toast,
		onResult: settle,
	};
	const restoreMutation = useApiMutation(restoreOptions);

	function send(batchIds: ReadonlyArray<string>, resolutions: Resolutions): void {
		const input: RestoreInput = { batchIds, resolutions };

		void restoreMutation.run(input);
	}

	function settle(result: ApiResult<RestoreOutcome>, { batchIds, resolutions }: RestoreInput): void {
		if (!result.ok) {
			setPending(null);

			return;
		}

		if (result.data.status === STATUS.conflicts) {
			setPending({ batchIds, resolutions, conflicts: result.data.conflicts });

			return;
		}

		setPending(null);

		const message = withLinksStayingEnded(t('trash.toasts.restored', { count: result.data.items.length }), result.data.revokedLinkCount, t);

		showToast({ tone: 'success', message, actions: locationActionsOf(result.data.items) });
	}

	// Where the restored items are, when they all went back to one folder.
	function locationActionsOf(items: ReadonlyArray<NodeDto>): ReadonlyArray<ToastAction> {
		const folderIds = new Set(items.map((item) => item.parentId));
		const [folderId] = folderIds;
		const isOneFolder = folderIds.size === 1 && folderId !== undefined && folderId !== null;

		return isOneFolder ? [goTo.toLocation(folderId)] : [];
	}

	function resolve(resolutions: Resolutions): void {
		if (pending === null) {
			return;
		}

		const merged = new Map([...pending.resolutions, ...resolutions]);

		send(pending.batchIds, merged);
	}

	return { restore: (batchIds) => send(batchIds, new Map()), conflicts: pending?.conflicts ?? null, resolve, cancel: () => setPending(null) };
}

function sendRestore({ batchIds, resolutions }: RestoreInput): Promise<ApiResult<RestoreOutcome>> {
	const items = batchIds.map((batchId) => ({ batchId, resolution: resolutions.get(batchId) }));

	return restoreFromTrash({ items });
}
