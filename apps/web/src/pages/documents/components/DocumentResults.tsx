import { ReceiptText } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import LoadingRows from '@/components/drive/LoadingRows';
import type { NodeActions } from '@/components/drive/nodeActions';
import StateMessage from '@/components/drive/StateMessage';
import BusyButton from '@/components/ui/BusyButton';

import type { Documents } from '../hooks/useDocuments';
import DocumentTable from './DocumentTable';

type DocumentResultsProps = {
	readonly documents: Documents;
	readonly isFiltering: boolean;
	readonly actions: NodeActions;
};

type ReadyDocuments = Extract<Documents, { status: 'ready' }>;

type DocumentListProps = Omit<DocumentResultsProps, 'documents'> & { readonly documents: ReadyDocuments };

/**
 * The table under the filters: loading, failed, empty (with or without filters) or the documents.
 */
export default function DocumentResults({ documents, isFiltering, actions }: DocumentResultsProps): ReactElement {
	const { t } = useTranslation();

	if (documents.status === 'loading') {
		return <LoadingRows />;
	}

	if (documents.status === 'failed') {
		return (
			<StateMessage
				tone="alert"
				title={t('states.loadFailed')}
				text={t('states.loadFailedHint')}
				action={{ label: t('session.retry'), onClick: documents.retry }}
			/>
		);
	}

	return <DocumentList documents={documents} isFiltering={isFiltering} actions={actions} />;
}

function DocumentList({ documents, isFiltering, actions }: DocumentListProps): ReactElement {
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
			<DocumentTable entries={documents.entries} actions={actions} />
			{documents.hasMore && (
				<div className="list-footer">
					<BusyButton className="button button-secondary" isBusy={documents.isLoadingMore} onClick={documents.loadMore}>
						{t('folders.loadMore')}
					</BusyButton>
				</div>
			)}
		</>
	);
}
