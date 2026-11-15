import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { EmptyTrashResponse, TrashEntry } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { deleteFromTrash, emptyTrash } from '@/api/drive/trashApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useApiMutation, type ApiMutationOptions } from '@/api/useApiMutation';
import { useToast } from '@/components/toast/toastContext';
import ConfirmDialog from '@/components/ui/overlays/confirmDialog/ConfirmDialog';
import { DIALOG, FAILURE_DISPLAY } from '@/constants/archeion';

// What waits for a confirmation: emptying the whole trash, or deleting the chosen items for good.
export type Confirming = { readonly type: 'empty' } | { readonly type: 'delete'; readonly entries: ReadonlyArray<TrashEntry> };

type TrashConfirmDialogProps = {
	readonly confirming: Confirming;
	// How many items the trash lists, for the warning before emptying it.
	readonly total: number;
	readonly onDeleted: () => void;
	readonly onClose: () => void;
};

const REFRESHED = [QUERY_KEYS.trash, QUERY_KEYS.usage, QUERY_KEYS.driveWide];

/**
 * The dialog stays open, its button waiting, until the request answers.
 */
export default function TrashConfirmDialog({ confirming, total, onDeleted, onClose }: TrashConfirmDialogProps): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const emptyOptions: ApiMutationOptions<null, EmptyTrashResponse> = {
		call: emptyTrash,
		invalidates: REFRESHED,
		failureDisplay: FAILURE_DISPLAY.toast,
		onResult: announceEmptied,
	};
	const deleteOptions: ApiMutationOptions<ReadonlyArray<TrashEntry>, EmptyTrashResponse> = {
		call: deleteEntries,
		invalidates: REFRESHED,
		failureDisplay: FAILURE_DISPLAY.toast,
		onResult: announceDeleted,
	};
	const emptying = useApiMutation(emptyOptions);
	const deleting = useApiMutation(deleteOptions);

	function announceEmptied(result: ApiResult<EmptyTrashResponse>): void {
		onClose();

		if (result.ok) {
			showToast({ tone: 'success', message: t('trash.toasts.emptied', { count: result.data.removedItems }) });
		}
	}

	function announceDeleted(result: ApiResult<EmptyTrashResponse>, chosen: ReadonlyArray<TrashEntry>): void {
		onClose();

		if (result.ok) {
			onDeleted();
			showToast({ tone: 'success', message: t('trash.toasts.deleted', { count: chosen.length }) });
		}
	}

	// The dialog only waits for the answer: the toasts say how it went.
	async function confirmEmpty(): Promise<void> {
		await emptying.run(null);
	}

	async function confirmDelete(chosen: ReadonlyArray<TrashEntry>): Promise<void> {
		await deleting.run(chosen);
	}

	if (confirming.type === DIALOG.empty) {
		return (
			<ConfirmDialog title={t('trash.empty.title')} confirmLabel={t('trash.empty.confirm')} onConfirm={confirmEmpty} onClose={onClose}>
				<p>{t('trash.empty.warning', { count: total })}</p>
			</ConfirmDialog>
		);
	}

	const { entries } = confirming;

	return (
		<ConfirmDialog
			title={t('trash.deleteForever.title', { count: entries.length })}
			confirmLabel={t('trash.deleteForever.confirm')}
			onConfirm={() => confirmDelete(entries)}
			onClose={onClose}
		>
			<p>{t('trash.deleteForever.warning', { count: entries.length, name: entries[0]?.node.name })}</p>
		</ConfirmDialog>
	);
}

function deleteEntries(chosen: ReadonlyArray<TrashEntry>): Promise<ApiResult<EmptyTrashResponse>> {
	return deleteFromTrash({ batchIds: chosen.map((entry) => entry.batchId) });
}
