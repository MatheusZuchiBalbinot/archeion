import { FileDown } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import BusyButton from '@/components/ui/BusyButton';
import PageHeader from '@/components/ui/pageHeader/PageHeader';
import { DUE_SOON_DAYS, ICON_SIZE, STATUS } from '@/constants/archeion';
import type { DocumentFilters } from '@/domain/documents/documentFilters';
import AiAllowance from '@/features/assistant/aiAllowance/AiAllowance';
import { centsOf } from '@/features/details/domain/documentFields/documentFields';
import NodeDialogs from '@/features/itemDialogs/nodeDialogs/NodeDialogs';
import { NodeActionsContext } from '@/features/items/nodeActionsContext';
import { useNodeActions } from '@/features/items/useNodeActions/useNodeActions';
import { usePageDialog } from '@/features/items/useNodeActions/usePageDialog';
import BulkBar from '@/features/selection/BulkBar';
import { useBulkSelection, type BulkSelectionInput } from '@/features/selection/useBulkSelection';
import { useIsAssistantAvailable } from '@/features/session/useIsAssistantAvailable';
import { useAddressMirror } from '@/hooks/useAddressMirror';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

import { documentFilterAddressOf, documentFilterInputOf } from '../documentFilterAddress';
import DocumentFilterBar, { type DocumentFilterInput } from '../documentFilterBar/DocumentFilterBar';
import DocumentResults from '../DocumentResults';
import SpendingChart from '../spendingChart/SpendingChart';
import { useDocuments } from '../useDocuments';
import { useExportDocuments } from '../useExportDocuments';
import { useReadAllDocuments, type ReadAllState } from './useReadAllDocuments';

const TYPING_DELAY_MS = 400;

export default function DocumentsPage(): ReactElement {
	const { t } = useTranslation();
	const [searchParams] = useSearchParams();
	// Read from the address once; the address follows the filters after.
	const [input, setInput] = useState(() => documentFilterInputOf(searchParams));
	const settledAmount = useDebouncedValue(input.minAmount, TYPING_DELAY_MS);
	const filters = filtersOf(input, settledAmount);
	const isFiltering = [filters.kind, filters.month, filters.minAmountCents, filters.counterparty, filters.dueWithinDays].some(
		(value) => value !== null,
	);
	const documents = useDocuments(filters);
	const nodes = documents.status === STATUS.ready ? documents.entries.map((entry) => entry.item.node) : [];
	const { dialog, openDialog, closeDialog } = usePageDialog({ items: nodes, claimsUnowned: true });
	const actions = useNodeActions({ openDialog, showDetails: () => undefined, items: nodes });
	const bulkSelectionInput: BulkSelectionInput = {
		nodes,
		isDialogOpen: dialog !== null,
		onMove: (moving) => openDialog({ type: 'move', nodes: moving }),
		// The year's receipts into an "Income tax" collection, say.
		onCollect: (collecting) => openDialog({ type: 'collect', nodes: collecting }),
		loadAll: null,
	};
	const { selection, bulkBar } = useBulkSelection(bulkSelectionInput);
	const exporting = useExportDocuments(filters);
	// An empty list has nothing to export.
	const hasDocuments = nodes.length > 0;
	const readAll = useReadAllDocuments();
	const isReading = readAll.state.status === STATUS.reading;
	const isAssistantAvailable = useIsAssistantAvailable();
	// Without a model the documents already read still list; reading more is what goes.
	const hasReadAll = isAssistantAvailable && (readAll.pending > 0 || isReading);

	useDocumentTitle(t('documents.title'));
	useAddressMirror(documentFilterAddressOf(input, settledAmount));

	// The chart's bar picked again lets go of the month: the field's empty value.
	function handlePickMonth(month: string | null): void {
		setInput({ ...input, month: month ?? '' });
	}

	return (
		<NodeActionsContext value={actions}>
			<>
				<PageHeader
					eyebrow={t('nav.sections.tools')}
					title={t('documents.title')}
					description={t('documents.description')}
					actions={
						<>
							<BusyButton
								className="button button-secondary"
								disabled={!hasDocuments}
								isBusy={exporting.isExporting}
								onClick={() => void exporting.start()}
							>
								{!exporting.isExporting && <FileDown size={ICON_SIZE.md} aria-hidden="true" />}
								{t('documents.export')}
							</BusyButton>
							{isAssistantAvailable && <AiAllowance />}
							{hasReadAll && (
								<BusyButton className="button" isBusy={isReading} onClick={() => void readAll.start()}>
									<ReadAllLabel state={readAll.state} pending={readAll.pending} />
								</BusyButton>
							)}
						</>
					}
				/>
				<DocumentFilterBar input={input} onChange={setInput} />
				<SpendingChart filters={filters} onPickMonth={handlePickMonth} />
				<DocumentResults
					filters={filters}
					documents={documents}
					isFiltering={isFiltering}
					selection={selection}
					onPickCounterparty={(counterparty) => setInput({ ...input, counterparty })}
				/>
				{bulkBar !== null && <BulkBar {...bulkBar} />}
				<NodeDialogs dialog={dialog} onClose={closeDialog} />
			</>
		</NodeActionsContext>
	);
}

// The amount waits for typing to settle, so each keystroke is not a request.
function filtersOf(input: DocumentFilterInput, settledAmount: string): DocumentFilters {
	return {
		sort: input.sort,
		kind: input.kind,
		month: input.month === '' ? null : input.month,
		minAmountCents: centsOf(settledAmount),
		counterparty: input.counterparty,
		dueWithinDays: input.isDueSoon ? DUE_SOON_DAYS : null,
	};
}

function ReadAllLabel({ state, pending }: { readonly state: ReadAllState; readonly pending: number }): ReactElement {
	const { t } = useTranslation();

	if (state.status === STATUS.reading) {
		return <span role="status">{t('documents.readAll.reading', { done: state.done, total: state.done + state.remaining })}</span>;
	}

	return <>{t('documents.readAll.start', { count: pending })}</>;
}
