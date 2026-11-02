import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { DocumentFilters } from '@/api/documentsApi';
import NodeDialogs from '@/components/nodeDialogs/NodeDialogs/NodeDialogs';
import { useNodeActions, type NodeDialog } from '@/components/nodes/useNodeActions/useNodeActions';
import BusyButton from '@/components/ui/BusyButton/BusyButton';
import { centsOf } from '@/domain/items/documentFields';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

import DocumentFilterBar, { type DocumentFilterInput } from '../DocumentFilterBar/DocumentFilterBar';
import DocumentResults from '../DocumentResults/DocumentResults';
import { useDocuments } from '../useDocuments/useDocuments';
import { useReadAllDocuments, type ReadAllState } from './useReadAllDocuments';

const TYPING_DELAY_MS = 400;
const NO_FILTERS: DocumentFilterInput = { sort: 'date', kind: null, month: '', minAmount: '' };

/**
 * The documents whose fields were read, as a table to filter and sort: "bills of October over
 * 500". Fields are read from a file's details panel, or for every file that looks like a document
 * at once, on request.
 */
export default function DocumentsPage(): ReactElement {
	const { t } = useTranslation();
	const [input, setInput] = useState<DocumentFilterInput>(NO_FILTERS);
	const [dialog, setDialog] = useState<NodeDialog | null>(null);
	const settledAmount = useDebouncedValue(input.minAmount, TYPING_DELAY_MS);
	const filters = filtersOf(input, settledAmount);
	const isFiltering = filters.kind !== null || filters.month !== null || filters.minAmountCents !== null;
	const documents = useDocuments(filters);
	const nodes = documents.status === 'ready' ? documents.entries.map((entry) => entry.item.node) : [];
	const actions = useNodeActions({ openDialog: setDialog, showDetails: () => undefined, items: nodes });
	const readAll = useReadAllDocuments();
	const isReading = readAll.state.status === 'reading';
	const hasReadAll = readAll.pending > 0 || isReading;

	useDocumentTitle(t('documents.title'));

	return (
		<>
			<div className="page-header">
				<div className="page-heading">
					<p className="page-eyebrow">{t('nav.sections.tools')}</p>
					<h1 tabIndex={-1} className="page-title">
						{t('documents.title')}
					</h1>
					<p className="page-desc">{t('documents.description')}</p>
				</div>
				{hasReadAll && (
					<div className="page-actions">
						<BusyButton className="button" isBusy={isReading} onClick={() => void readAll.start()}>
							<ReadAllLabel state={readAll.state} pending={readAll.pending} />
						</BusyButton>
					</div>
				)}
			</div>
			<DocumentFilterBar input={input} onChange={setInput} />
			<DocumentResults documents={documents} isFiltering={isFiltering} actions={actions} />
			<NodeDialogs dialog={dialog} onClose={() => setDialog(null)} />
		</>
	);
}

// The amount waits for typing to settle, so each keystroke is not a request.
function filtersOf(input: DocumentFilterInput, settledAmount: string): DocumentFilters {
	return { sort: input.sort, kind: input.kind, month: input.month === '' ? null : input.month, minAmountCents: centsOf(settledAmount) };
}

function ReadAllLabel({ state, pending }: { readonly state: ReadAllState; readonly pending: number }): ReactElement {
	const { t } = useTranslation();

	if (state.status === 'reading') {
		return <span role="status">{t('documents.readAll.reading', { done: state.done, total: state.done + state.remaining })}</span>;
	}

	return <>{t('documents.readAll.start', { count: pending })}</>;
}
