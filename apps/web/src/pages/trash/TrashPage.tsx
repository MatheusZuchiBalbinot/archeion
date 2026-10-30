import { useQueryClient } from '@tanstack/react-query';
import { RotateCcw, Trash2 } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { TRASH_RETENTION_DAYS, type TrashEntry } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { emptyTrash } from '@/api/trashApi';
import { useToast } from '@/components/toast/toastContext';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

import RestoreConflictDialog from './components/RestoreConflictDialog';
import TrashList from './components/TrashList';
import { useRestore } from './hooks/useRestore';
import { useTrashListing } from './hooks/useTrashListing';

const ACTION_ICON_SIZE = 16;
const STATE_ICON_SIZE = 22;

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

	// The dialog stays open, its button waiting, until the trash is empty or the request failed.
	async function confirmEmpty(): Promise<void> {
		const result = await emptyTrash();

		setIsConfirmingEmpty(false);

		if (!result.ok) {
			showToast({ tone: 'error', message: t('folders.errors.generic') });

			return;
		}

		await Promise.all([queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trash }), queryClient.invalidateQueries({ queryKey: QUERY_KEYS.usage })]);
		showToast({ tone: 'success', message: t('trash.toasts.emptied', { count: result.data.removedItems }) });
	}

	return (
		<>
			<div className="page-header">
				<div className="page-heading">
					<p className="page-eyebrow">{t('nav.sections.library')}</p>
					<h1 tabIndex={-1} className="page-title">
						{t('trash.heading')}
					</h1>
					<p className="page-desc">{t('trash.intro', { days: TRASH_RETENTION_DAYS })}</p>
				</div>
				{entries.length > 0 && (
					<div className="page-actions">
						<button type="button" className="button button-secondary" onClick={() => setIsConfirmingEmpty(true)}>
							<Trash2 size={ACTION_ICON_SIZE} aria-hidden="true" />
							{t('trash.empty.open')}
						</button>
						<button type="button" className="button" disabled={selectedIds.length === 0} onClick={() => restore(selectedIds)}>
							<RotateCcw size={ACTION_ICON_SIZE} aria-hidden="true" />
							{t('trash.restoreSelected', { count: selectedIds.length })}
						</button>
					</div>
				)}
			</div>
			<div className="card">
				{listing.status === 'loading' && (
					<p role="status" className="state muted">
						{t('folders.loading')}
					</p>
				)}
				{listing.status === 'failed' && (
					<div role="alert" className="state">
						<p className="state-title">{t('folders.loadFailed')}</p>
						<button type="button" className="button button-secondary" onClick={listing.retry}>
							{t('session.retry')}
						</button>
					</div>
				)}
				{listing.status === 'ready' && entries.length === 0 && (
					<div className="state">
						<span className="state-icon">
							<Trash2 size={STATE_ICON_SIZE} aria-hidden="true" />
						</span>
						<p className="state-title">{t('trash.isEmpty')}</p>
					</div>
				)}
				{entries.length > 0 && <TrashList entries={entries} selected={selected} onToggle={toggle} onRestore={(entry) => restore([entry.batchId])} />}
				{listing.status === 'ready' && listing.hasMore && (
					<div className="list-footer">
						<button type="button" className="button button-secondary" disabled={listing.isLoadingMore} onClick={listing.loadMore}>
							{t('folders.loadMore')}
						</button>
					</div>
				)}
			</div>
			{restoring.conflicts !== null && (
				<RestoreConflictDialog
					// A new set of conflicts starts the dialog from its first one.
					key={restoring.conflicts.map((conflict) => conflict.batchId).join()}
					conflicts={restoring.conflicts}
					onResolved={restoring.resolve}
					onCancel={restoring.cancel}
				/>
			)}
			{isConfirmingEmpty && (
				<ConfirmDialog
					title={t('trash.empty.title')}
					confirmLabel={t('trash.empty.confirm')}
					onConfirm={confirmEmpty}
					onClose={() => setIsConfirmingEmpty(false)}
				>
					<p>{t('trash.empty.warning', { count: entries.length })}</p>
				</ConfirmDialog>
			)}
		</>
	);
}
