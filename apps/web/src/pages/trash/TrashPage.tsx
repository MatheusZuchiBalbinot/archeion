import { useQueryClient } from '@tanstack/react-query';
import { SearchX, Trash2 } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { TRASH_RETENTION_DAYS, type TrashEntry } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { QUERY_KEYS } from '@/api/queryKeys';
import { deleteFromTrash, emptyTrash } from '@/api/trashApi';
import LoadingRows from '@/components/drive/LoadingRows';
import StateMessage from '@/components/drive/StateMessage';
import { useToast } from '@/components/toast/toastContext';
import BusyButton from '@/components/ui/BusyButton';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { useEscapeKey } from '@/components/ui/useEscapeKey';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

import RestoreConflictDialog from './components/RestoreConflictDialog';
import TrashBulkBar from './components/TrashBulkBar';
import TrashFilterBar from './components/TrashFilterBar';
import TrashList from './components/TrashList';
import { useRestore } from './hooks/useRestore';
import { useTrashListing } from './hooks/useTrashListing';

// What waits for a confirmation: emptying the whole trash, or deleting the chosen items for good.
type Confirming = { readonly type: 'empty' } | { readonly type: 'delete'; readonly entries: ReadonlyArray<TrashEntry> };

const ACTION_ICON_SIZE = 16;
const TYPING_DELAY_MS = 300;

// oxlint-disable-next-line complexity -- Over the limit before the limit came in: split it the next time it changes.
export default function TrashPage(): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const queryClient = useQueryClient();
	const [filterText, setFilterText] = useState('');
	const settledText = useDebouncedValue(filterText.trim(), TYPING_DELAY_MS);
	const listing = useTrashListing(settledText === '' ? null : settledText);
	const isFiltering = settledText !== '';
	const restoring = useRestore();
	const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
	const [confirming, setConfirming] = useState<Confirming | null>(null);
	const entries = listing.status === 'ready' ? listing.entries : [];
	const selectedEntries = entries.filter((entry) => selected.has(entry.batchId));
	const selectedIds = selectedEntries.map((entry) => entry.batchId);
	const isDialogOpen = confirming !== null || restoring.conflicts !== null;

	useDocumentTitle(t('trash.title'));
	useEscapeKey(selectedIds.length > 0 && !isDialogOpen, clearSelection);

	function clearSelection(): void {
		setSelected(new Set());
	}

	function toggle(entry: TrashEntry): void {
		const next = new Set(selected);

		if (!next.delete(entry.batchId)) {
			next.add(entry.batchId);
		}

		setSelected(next);
	}

	function restore(batchIds: ReadonlyArray<string>): void {
		clearSelection();
		restoring.restore(batchIds);
	}

	// The dialog stays open, its button waiting, until the request answers.
	async function confirmEmpty(): Promise<void> {
		const result = await emptyTrash();

		setConfirming(null);

		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });

			return;
		}

		await refreshAfterDeleting();
		showToast({ tone: 'success', message: t('trash.toasts.emptied', { count: result.data.removedItems }) });
	}

	async function confirmDelete(chosen: ReadonlyArray<TrashEntry>): Promise<void> {
		const result = await deleteFromTrash({ batchIds: chosen.map((entry) => entry.batchId) });

		setConfirming(null);

		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });

			return;
		}

		clearSelection();
		await refreshAfterDeleting();
		showToast({ tone: 'success', message: t('trash.toasts.deleted', { count: chosen.length }) });
	}

	async function refreshAfterDeleting(): Promise<void> {
		await Promise.all([queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trash }), queryClient.invalidateQueries({ queryKey: QUERY_KEYS.usage })]);
	}

	function askToDeleteSelected(): void {
		setConfirming({ type: 'delete', entries: selectedEntries });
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
						<button type="button" className="button button-secondary" onClick={() => setConfirming({ type: 'empty' })}>
							<Trash2 size={ACTION_ICON_SIZE} aria-hidden="true" />
							{t('trash.empty.open')}
						</button>
					</div>
				)}
			</div>
			{selectedIds.length > 0 && (
				<TrashBulkBar count={selectedIds.length} onRestore={() => restore(selectedIds)} onDelete={askToDeleteSelected} onClear={clearSelection} />
			)}
			{(entries.length > 0 || isFiltering) && <TrashFilterBar text={filterText} onChange={setFilterText} />}
			<div className="card">
				{listing.status === 'loading' && <LoadingRows />}
				{listing.status === 'failed' && (
					<StateMessage
						tone="alert"
						title={t('states.loadFailed')}
						text={t('states.loadFailedHint')}
						action={{ label: t('session.retry'), onClick: listing.retry }}
					/>
				)}
				{listing.status === 'ready' && entries.length === 0 && !isFiltering && (
					<StateMessage icon={Trash2} title={t('trash.isEmpty')} text={t('trash.isEmptyHint', { days: TRASH_RETENTION_DAYS })} />
				)}
				{listing.status === 'ready' && entries.length === 0 && isFiltering && (
					<StateMessage icon={SearchX} title={t('trash.noMatch', { text: settledText })} text={t('search.emptyHint')} />
				)}
				{entries.length > 0 && <TrashList entries={entries} selected={selected} onToggle={toggle} onRestore={(entry) => restore([entry.batchId])} />}
				{listing.status === 'ready' && listing.hasMore && (
					<div className="list-footer">
						<BusyButton className="button button-secondary" isBusy={listing.isLoadingMore} onClick={listing.loadMore}>
							{t('folders.loadMore')}
						</BusyButton>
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
			{confirming?.type === 'empty' && (
				<ConfirmDialog
					title={t('trash.empty.title')}
					confirmLabel={t('trash.empty.confirm')}
					onConfirm={confirmEmpty}
					onClose={() => setConfirming(null)}
				>
					<p>{t('trash.empty.warning', { count: entries.length })}</p>
				</ConfirmDialog>
			)}
			{confirming?.type === 'delete' && (
				<ConfirmDialog
					title={t('trash.deleteForever.title', { count: confirming.entries.length })}
					confirmLabel={t('trash.deleteForever.confirm')}
					onConfirm={() => confirmDelete(confirming.entries)}
					onClose={() => setConfirming(null)}
				>
					<p>{t('trash.deleteForever.warning', { count: confirming.entries.length, name: confirming.entries[0]?.node.name })}</p>
				</ConfirmDialog>
			)}
		</>
	);
}
