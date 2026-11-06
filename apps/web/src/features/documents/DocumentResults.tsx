import { ReceiptText } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import LoadingRows from '@/components/ui/feedback/loadingRows/LoadingRows';
import LoadMoreFooter from '@/components/ui/feedback/loadMoreFooter/LoadMoreFooter';
import StateMessage from '@/components/ui/feedback/stateMessage/StateMessage';
import { STATUS } from '@/constants/archeion';

import DocumentTable from './documentTable/DocumentTable';
import type { Documents } from './useDocuments';

type DocumentResultsProps = {
	readonly documents: Documents;
	readonly isFiltering: boolean;
};

type ReadyDocuments = Extract<Documents, { status: 'ready' }>;

type DocumentListProps = Omit<DocumentResultsProps, 'documents'> & { readonly documents: ReadyDocuments };

export default function DocumentResults({ documents, isFiltering }: DocumentResultsProps): ReactElement {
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

	return <DocumentList documents={documents} isFiltering={isFiltering} />;
}

function DocumentList({ documents, isFiltering }: DocumentListProps): ReactElement {
	const { t } = useTranslation();

	if (documents.entries.length === 0) {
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
			<DocumentTable entries={documents.entries} />
			{documents.hasMore && <LoadMoreFooter isLoading={documents.isLoadingMore} onLoadMore={documents.loadMore} />}
		</>
	);
}
