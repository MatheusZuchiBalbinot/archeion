import { Trash2 } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { TRASH_RETENTION_DAYS, type TrashEntry } from '@archeion/shared';

import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useEscapeKey } from '@/hooks/useEscapeKey';

import RestoreConflictDialog from '../RestoreConflictDialog/RestoreConflictDialog';
import TrashBulkBar from '../TrashBulkBar/TrashBulkBar';
import TrashConfirmDialog, { type Confirming } from '../TrashConfirmDialog/TrashConfirmDialog';
import TrashFilterBar from '../TrashFilterBar/TrashFilterBar';
import TrashResults from '../TrashResults/TrashResults';
import { useRestore } from '../useRestore/useRestore';
import { useTrashListing } from '../useTrashListing/useTrashListing';

const ACTION_ICON_SIZE = 16;
const TYPING_DELAY_MS = 300;

export default function TrashPage(): ReactElement {
	const { t } = useTranslation();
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

	function restoreEntry(entry: TrashEntry): void {
		restore([entry.batchId]);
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
				<TrashResults
					listing={listing}
					filterText={isFiltering ? settledText : null}
					selected={selected}
					onToggle={toggle}
					onRestore={restoreEntry}
				/>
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
			{confirming !== null && (
				<TrashConfirmDialog confirming={confirming} total={entries.length} onDeleted={clearSelection} onClose={() => setConfirming(null)} />
			)}
		</>
	);
}
