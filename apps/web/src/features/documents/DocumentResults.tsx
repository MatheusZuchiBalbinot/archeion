import { useQuery } from '@tanstack/react-query';
import { ReceiptText } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { documentSummaryQuery } from '@/api/drive/documentsApi';
import LoadingRows from '@/components/ui/feedback/loadingRows/LoadingRows';
import LoadMoreFooter from '@/components/ui/feedback/loadMoreFooter/LoadMoreFooter';
import StateMessage from '@/components/ui/feedback/stateMessage/StateMessage';
import { STATUS } from '@/constants/archeion';
import type { DocumentFilters } from '@/domain/documentFilters';
import type { Selection } from '@/features/selection/useSelection/useSelection';

import DocumentTable from './documentTable/DocumentTable';
import type { Documents } from './useDocuments';

type DocumentResultsProps = {
	readonly documents: Documents;
	// What the table's last line adds up: every document the filters keep, not only those loaded.
	readonly filters: DocumentFilters;
	readonly isFiltering: boolean;
	readonly selection: Selection;
	// Filters the page by a party picked in the table.
	readonly onPickCounterparty: (counterparty: string) => void;
};

type ReadyDocuments = Extract<Documents, { status: 'ready' }>;

type DocumentListProps = Omit<DocumentResultsProps, 'documents'> & { readonly documents: ReadyDocuments };

export default function DocumentResults({
	documents,
	filters,
	isFiltering,
	selection,
	onPickCounterparty,
}: DocumentResultsProps): ReactElement {
	const { t } = useTranslation();

	if (documents.status === STATUS.loading) {
		return <LoadingRows />;
	}

	if (documents.status === STATUS.failed) {
		return (
			<StateMessage
				tone="alert"
				title={t('states.loadFailed')}
				text={t('states.loadFailedHint')}
				action={{ label: t('session.retry'), onClick: documents.retry }}
			/>
		);
	}

	return (
		<DocumentList
			documents={documents}
			filters={filters}
			isFiltering={isFiltering}
			selection={selection}
			onPickCounterparty={onPickCounterparty}
		/>
	);
}

function DocumentList({
	documents,
	filters,
	isFiltering,
	selection,
	onPickCounterparty,
}: DocumentListProps): ReactElement {
	const { t } = useTranslation();
	const { data: summary } = useQuery(documentSummaryQuery(filters));

	if (documents.items.length === 0) {
		return (
			<StateMessage
				icon={ReceiptText}
				title={isFiltering ? t('documents.emptyFiltered') : t('documents.empty')}
				text={isFiltering ? t('documents.emptyFilteredHint') : t('documents.emptyHint')}
			/>
		);
	}

	return (
		<>
			<DocumentTable
				entries={documents.items}
				summary={summary?.ok === true ? summary.data : null}
				selection={selection}
				onPickCounterparty={onPickCounterparty}
			/>
			{documents.hasMore && <LoadMoreFooter isLoading={documents.isLoadingMore} onLoadMore={documents.loadMore} />}
		</>
	);
}
