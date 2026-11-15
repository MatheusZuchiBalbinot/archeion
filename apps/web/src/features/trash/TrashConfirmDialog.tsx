import { useQueryClient } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { TrashEntry } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { deleteFromTrash, emptyTrash } from '@/api/drive/trashApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useToast } from '@/components/toast/toastContext';
import ConfirmDialog from '@/components/ui/overlays/confirmDialog/ConfirmDialog';
import { DIALOG } from '@/constants/archeion';

// What waits for a confirmation: emptying the whole trash, or deleting the chosen items for good.
export type Confirming = { readonly type: 'empty' } | { readonly type: 'delete'; readonly entries: ReadonlyArray<TrashEntry> };

type TrashConfirmDialogProps = {
	readonly confirming: Confirming;
	// How many items the trash lists, for the warning before emptying it.
	readonly total: number;
	readonly onDeleted: () => void;
	readonly onClose: () => void;
};

/**
 * The dialog stays open, its button waiting, until the request answers.
 */
export default function TrashConfirmDialog({ confirming, total, onDeleted, onClose }: TrashConfirmDialogProps): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const queryClient = useQueryClient();

	async function refreshAfterDeleting(): Promise<void> {
		const refreshed = [QUERY_KEYS.trash, QUERY_KEYS.usage, QUERY_KEYS.driveWide];

		await Promise.all(refreshed.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
	}

	async function confirmEmpty(): Promise<void> {
		const result = await emptyTrash();

		onClose();

		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });

			return;
		}

		await refreshAfterDeleting();
		showToast({ tone: 'success', message: t('trash.toasts.emptied', { count: result.data.removedItems }) });
	}

	async function confirmDelete(chosen: ReadonlyArray<TrashEntry>): Promise<void> {
		const result = await deleteFromTrash({ batchIds: chosen.map((entry) => entry.batchId) });

		onClose();

		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });

			return;
		}

		onDeleted();
		await refreshAfterDeleting();
		showToast({ tone: 'success', message: t('trash.toasts.deleted', { count: chosen.length }) });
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
