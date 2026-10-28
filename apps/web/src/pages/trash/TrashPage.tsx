import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { TrashEntry } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { emptyTrash } from '@/api/trashApi';
import { useToast } from '@/components/toast/toastContext';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

import EmptyTrashDialog from './components/EmptyTrashDialog';
import RestoreConflictDialog from './components/RestoreConflictDialog';
import TrashList from './components/TrashList';
import { useRestore } from './hooks/useRestore';
import { useTrashListing } from './hooks/useTrashListing';

export default function TrashPage(): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const queryClient = useQueryClient();
	const listing = useTrashListing();
	const restoring = useRestore();
	const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
	const [isConfirmingEmpty, setIsConfirmingEmpty] = useState(false);
	const entries = listing.status === 'ready' ? listing.entries : [];
	const selectedIds = entries.map((entry) => entry.batchId).filter((batchId) => selected.has(batchId));

	useDocumentTitle(t('trash.title'));

	function toggle(entry: TrashEntry): void {
		const next = new Set(selected);

		if (!next.delete(entry.batchId)) {
			next.add(entry.batchId);
		}

		setSelected(next);
	}

	function restore(batchIds: ReadonlyArray<string>): void {
		setSelected(new Set());
		restoring.restore(batchIds);
	}

	async function confirmEmpty(): Promise<void> {
		setIsConfirmingEmpty(false);

		const result = await emptyTrash();

		if (!result.ok) {
			showToast({ tone: 'error', message: t('folders.errors.generic') });

			return;
		}

		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trash });
		showToast({ tone: 'success', message: t('trash.toasts.emptied', { count: result.data.removedItems }) });
	}

	return (
		<>
			<h1 tabIndex={-1}>{t('trash.heading')}</h1>
			<p className="muted">{t('trash.intro')}</p>
			{listing.status === 'loading' && <p role="status">{t('folders.loading')}</p>}
			{listing.status === 'failed' && (
				<div role="alert">
					<p>{t('folders.loadFailed')}</p>
					<button type="button" className="button" onClick={listing.retry}>
						{t('session.retry')}
					</button>
				</div>
			)}
			{listing.status === 'ready' && entries.length === 0 && <p>{t('trash.isEmpty')}</p>}
			{entries.length > 0 && (
				<>
					<div className="toolbar">
						<button type="button" className="button" disabled={selectedIds.length === 0} onClick={() => restore(selectedIds)}>
							{t('trash.restoreSelected', { count: selectedIds.length })}
						</button>
						<button type="button" className="button button-secondary" onClick={() => setIsConfirmingEmpty(true)}>
							{t('trash.empty.open')}
						</button>
					</div>
					<TrashList entries={entries} selected={selected} onToggle={toggle} onRestore={(entry) => restore([entry.batchId])} />
					{listing.status === 'ready' && listing.hasMore && (
						<button type="button" className="button button-secondary" disabled={listing.isLoadingMore} onClick={listing.loadMore}>
							{t('folders.loadMore')}
						</button>
					)}
				</>
			)}
			{restoring.conflicts !== null && (
				<RestoreConflictDialog
					// A new set of conflicts starts the dialog from its first one.
					key={restoring.conflicts.map((conflict) => conflict.batchId).join()}
					conflicts={restoring.conflicts}
					onResolved={restoring.resolve}
					onCancel={restoring.cancel}
				/>
			)}
			{isConfirmingEmpty && <EmptyTrashDialog onConfirm={() => void confirmEmpty()} onCancel={() => setIsConfirmingEmpty(false)} />}
		</>
	);
}
