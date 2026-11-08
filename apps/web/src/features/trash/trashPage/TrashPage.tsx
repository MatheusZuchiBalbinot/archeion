import { useQuery } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { TRASH_RETENTION_DAYS, TRASH_SORT, trashSortSchema, type TrashEntry, type TrashSort } from '@archeion/shared';

import { usageQuery } from '@/api/account/sessionApi';
import PageHeader from '@/components/ui/pageHeader/PageHeader';
import { ICON_SIZE, STATUS, TRASH_FILTER_PARAM, TRASH_SORT_PARAM, TYPING_DELAY_MS } from '@/constants/archeion';
import { useAddressMirror } from '@/hooks/useAddressMirror';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { formatBytes } from '@/lib/formatBytes';
import { localeOf } from '@/lib/locale';

import RestoreConflictDialog from '../restoreConflictDialog/RestoreConflictDialog';
import TrashBulkBar from '../TrashBulkBar';
import TrashConfirmDialog, { type Confirming } from '../TrashConfirmDialog';
import TrashFilterBar from '../TrashFilterBar';
import TrashPreviewDialog from '../TrashPreviewDialog';
import TrashResults from '../TrashResults';
import { useRestore } from '../useRestore';
import { useTrashListing } from '../useTrashListing';

export default function TrashPage(): ReactElement {
	const { t } = useTranslation();
	const [searchParams] = useSearchParams();
	// Read from the address once; the address follows the field after.
	const [filterText, setFilterText] = useState(() => searchParams.get(TRASH_FILTER_PARAM) ?? '');
	const settledText = useDebouncedValue(filterText.trim(), TYPING_DELAY_MS);
	const [sort, setSort] = useState(() => trashSortOf(searchParams.get(TRASH_SORT_PARAM)));
	const listing = useTrashListing(settledText === '' ? null : settledText, sort);
	const isFiltering = settledText !== '';
	const restoring = useRestore();
	const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
	const [confirming, setConfirming] = useState<Confirming | null>(null);
	const [previewing, setPreviewing] = useState<TrashEntry | null>(null);
	const entries = listing.status === STATUS.ready ? listing.entries : [];
	const selectedEntries = entries.filter((entry) => selected.has(entry.batchId));
	const selectedIds = selectedEntries.map((entry) => entry.batchId);
	const isDialogOpen = confirming !== null || restoring.conflicts !== null || previewing !== null;

	useDocumentTitle(t('trash.title'));
	useAddressMirror({ [TRASH_FILTER_PARAM]: settledText, [TRASH_SORT_PARAM]: sort === TRASH_SORT.recent ? null : sort });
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

	function restoreFromPreview(entry: TrashEntry): void {
		setPreviewing(null);
		restoreEntry(entry);
	}

	function deleteFromPreview(entry: TrashEntry): void {
		setPreviewing(null);
		setConfirming({ type: 'delete', entries: [entry] });
	}

	function askToDeleteSelected(): void {
		setConfirming({ type: 'delete', entries: selectedEntries });
	}

	return (
		<>
			<PageHeader
				eyebrow={t('nav.sections.library')}
				title={t('trash.heading')}
				description={t('trash.intro', { days: TRASH_RETENTION_DAYS })}
				actions={
					entries.length > 0 && (
						<button type="button" className="button button-secondary" onClick={() => setConfirming({ type: 'empty' })}>
							<Trash2 size={ICON_SIZE.md} aria-hidden="true" />
							{t('trash.empty.open')}
						</button>
					)
				}
			/>
			<TrashHeld />
			{selectedIds.length > 0 && (
				<TrashBulkBar count={selectedIds.length} onRestore={() => restore(selectedIds)} onDelete={askToDeleteSelected} onClear={clearSelection} />
			)}
			{(entries.length > 0 || isFiltering) && <TrashFilterBar text={filterText} onChange={setFilterText} sort={sort} onSortChange={setSort} />}
			<div className="card">
				<TrashResults
					listing={listing}
					filterText={isFiltering ? settledText : null}
					selected={selected}
					onToggle={toggle}
					onRestore={restoreEntry}
					onPreview={setPreviewing}
				/>
			</div>
			{previewing !== null && (
				<TrashPreviewDialog entry={previewing} onRestore={restoreFromPreview} onDelete={deleteFromPreview} onClose={() => setPreviewing(null)} />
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
			{confirming !== null && (
				<TrashConfirmDialog confirming={confirming} total={entries.length} onDeleted={clearSelection} onClose={() => setConfirming(null)} />
			)}
		</>
	);
}

// How many files the trash holds and their size, which still count against the space.
function TrashHeld(): ReactElement | null {
	const { t, i18n } = useTranslation();
	const { data: usage } = useQuery(usageQuery);

	if (usage?.ok !== true || usage.data.trashFiles === 0) {
		return null;
	}

	return (
		<p className="muted" role="status">
			{t('trash.held', { count: usage.data.trashFiles, size: formatBytes(usage.data.trashBytes, localeOf(i18n)) })}
		</p>
	);
}

// The address is the person's to edit: anything that is not a known order is the default one.
function trashSortOf(value: string | null): TrashSort {
	const parsed = trashSortSchema.safeParse(value);

	return parsed.success ? parsed.data : TRASH_SORT.recent;
}
