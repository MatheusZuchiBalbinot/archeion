import { ReceiptText } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { DocumentFilters } from '@/api/documentsApi';
import LoadingRows from '@/components/drive/LoadingRows';
import NodeDialogs from '@/components/drive/NodeDialogs';
import StateMessage from '@/components/drive/StateMessage';
import { useNodeActions, type NodeDialog } from '@/components/drive/useNodeActions';
import BusyButton from '@/components/ui/BusyButton';
import { centsOf } from '@/domain/documentFields';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

import DocumentFilterBar, { type DocumentFilterInput } from './components/DocumentFilterBar';
import DocumentTable from './components/DocumentTable';
import { useDocuments } from './hooks/useDocuments';
import { useReadAllDocuments, type ReadAllState } from './hooks/useReadAllDocuments';

const TYPING_DELAY_MS = 400;
const NO_FILTERS: DocumentFilterInput = { sort: 'date', kind: null, month: '', minAmount: '' };

/**
 * The documents whose fields were read, as a table to filter and sort: "bills of October over
 * 500". Fields are read from a file's details panel, or for every file that looks like a document
 * at once, on request.
 */
// oxlint-disable-next-line complexity -- Over the limit before the limit came in: split it the next time it changes.
export default function DocumentsPage(): ReactElement {
	const { t } = useTranslation();
	const [input, setInput] = useState<DocumentFilterInput>(NO_FILTERS);
	const [dialog, setDialog] = useState<NodeDialog | null>(null);
	const settledAmount = useDebouncedValue(input.minAmount, TYPING_DELAY_MS);
	const filters: DocumentFilters = {
		sort: input.sort,
		kind: input.kind,
		month: input.month === '' ? null : input.month,
		minAmountCents: centsOf(settledAmount),
	};
	const isFiltering = filters.kind !== null || filters.month !== null || filters.minAmountCents !== null;
	const documents = useDocuments(filters);
	const nodes = documents.status === 'ready' ? documents.entries.map((entry) => entry.item.node) : [];
	const actions = useNodeActions({ openDialog: setDialog, showDetails: () => undefined, items: nodes });
	const readAll = useReadAllDocuments();
	const isReading = readAll.state.status === 'reading';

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
				{(readAll.pending > 0 || isReading) && (
					<div className="page-actions">
						<BusyButton className="button" isBusy={isReading} onClick={() => void readAll.start()}>
							<ReadAllLabel state={readAll.state} pending={readAll.pending} />
						</BusyButton>
					</div>
				)}
			</div>
			<DocumentFilterBar input={input} onChange={setInput} />
			{documents.status === 'loading' && <LoadingRows />}
			{documents.status === 'failed' && (
				<StateMessage
					tone="alert"
					title={t('states.loadFailed')}
					text={t('states.loadFailedHint')}
					action={{ label: t('session.retry'), onClick: documents.retry }}
				/>
			)}
			{documents.status === 'ready' && documents.entries.length === 0 && (
				<StateMessage
					icon={ReceiptText}
					title={isFiltering ? t('documents.emptyFiltered') : t('documents.empty')}
					text={isFiltering ? t('documents.emptyFilteredHint') : t('documents.emptyHint')}
				/>
			)}
			{documents.status === 'ready' && documents.entries.length > 0 && <DocumentTable entries={documents.entries} actions={actions} />}
			{documents.status === 'ready' && documents.hasMore && (
				<div className="list-footer">
					<BusyButton className="button button-secondary" isBusy={documents.isLoadingMore} onClick={documents.loadMore}>
						{t('folders.loadMore')}
					</BusyButton>
				</div>
			)}
			<NodeDialogs dialog={dialog} onClose={() => setDialog(null)} />
		</>
	);
}

function ReadAllLabel({ state, pending }: { readonly state: ReadAllState; readonly pending: number }): ReactElement {
	const { t } = useTranslation();

	if (state.status === 'reading') {
		return <span role="status">{t('documents.readAll.reading', { done: state.done, total: state.done + state.remaining })}</span>;
	}

	return <>{t('documents.readAll.start', { count: pending })}</>;
}
