import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { DocumentFilters } from '@/api/drive/documentsApi';
import BusyButton from '@/components/ui/BusyButton';
import PageHeader from '@/components/ui/pageHeader/PageHeader';
import { STATUS } from '@/constants/archeion';
import AiAllowance from '@/features/assistant/aiAllowance/AiAllowance';
import { centsOf } from '@/features/details/domain/documentFields/documentFields';
import NodeDialogs from '@/features/itemDialogs/NodeDialogs';
import { NodeActionsContext } from '@/features/items/nodeActionsContext';
import { useNodeActions, type NodeDialog } from '@/features/items/useNodeActions/useNodeActions';
import { useIsAssistantAvailable } from '@/features/session/useIsAssistantAvailable';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

import DocumentFilterBar, { type DocumentFilterInput } from '../documentFilterBar/DocumentFilterBar';
import DocumentResults from '../DocumentResults';
import { useDocuments } from '../useDocuments';
import { useReadAllDocuments, type ReadAllState } from './useReadAllDocuments';

const TYPING_DELAY_MS = 400;
const NO_FILTERS: DocumentFilterInput = { sort: 'date', kind: null, month: '', minAmount: '' };

export default function DocumentsPage(): ReactElement {
	const { t } = useTranslation();
	const [input, setInput] = useState<DocumentFilterInput>(NO_FILTERS);
	const [dialog, setDialog] = useState<NodeDialog | null>(null);
	const settledAmount = useDebouncedValue(input.minAmount, TYPING_DELAY_MS);
	const filters = filtersOf(input, settledAmount);
	const isFiltering = filters.kind !== null || filters.month !== null || filters.minAmountCents !== null;
	const documents = useDocuments(filters);
	const nodes = documents.status === STATUS.ready ? documents.entries.map((entry) => entry.item.node) : [];
	const actions = useNodeActions({ openDialog: setDialog, showDetails: () => undefined, items: nodes });
	const readAll = useReadAllDocuments();
	const isReading = readAll.state.status === STATUS.reading;
	const isAssistantAvailable = useIsAssistantAvailable();
	// Without a model the documents already read still list; reading more is what goes.
	const hasReadAll = isAssistantAvailable && (readAll.pending > 0 || isReading);

	useDocumentTitle(t('documents.title'));

	return (
		<NodeActionsContext value={actions}>
			<>
				<PageHeader
					eyebrow={t('nav.sections.tools')}
					title={t('documents.title')}
					description={t('documents.description')}
					actions={
						isAssistantAvailable ? (
							<>
								<AiAllowance />
								{hasReadAll && (
									<BusyButton className="button" isBusy={isReading} onClick={() => void readAll.start()}>
										<ReadAllLabel state={readAll.state} pending={readAll.pending} />
									</BusyButton>
								)}
							</>
						) : null
					}
				/>
				<DocumentFilterBar input={input} onChange={setInput} />
				<DocumentResults documents={documents} isFiltering={isFiltering} />
				<NodeDialogs dialog={dialog} onClose={() => setDialog(null)} />
			</>
		</NodeActionsContext>
	);
}

// The amount waits for typing to settle, so each keystroke is not a request.
function filtersOf(input: DocumentFilterInput, settledAmount: string): DocumentFilters {
	return { sort: input.sort, kind: input.kind, month: input.month === '' ? null : input.month, minAmountCents: centsOf(settledAmount) };
}

function ReadAllLabel({ state, pending }: { readonly state: ReadAllState; readonly pending: number }): ReactElement {
	const { t } = useTranslation();

	if (state.status === STATUS.reading) {
		return <span role="status">{t('documents.readAll.reading', { done: state.done, total: state.done + state.remaining })}</span>;
	}

	return <>{t('documents.readAll.start', { count: pending })}</>;
}
