import { SearchX, Trash2 } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { TRASH_RETENTION_DAYS, type TrashEntry } from '@archeion/shared';

import LoadingRows from '@/components/ui/feedback/loadingRows/LoadingRows';
import LoadMoreFooter from '@/components/ui/feedback/loadMoreFooter/LoadMoreFooter';
import StateMessage from '@/components/ui/feedback/stateMessage/StateMessage';
import { STATUS } from '@/constants/archeion';

import TrashList from './TrashList';
import type { TrashListing } from './useTrashListing';

type TrashResultsProps = {
	readonly listing: TrashListing;
	// The part of a name the list is narrowed to, or null when it lists the whole trash.
	readonly filterText: string | null;
	// Narrowed to a kind of item too, so an empty list may hold nothing of that kind.
	readonly isTypeFiltered: boolean;
	readonly selected: ReadonlySet<string>;
	readonly onToggle: (entry: TrashEntry) => void;
	readonly onRestore: (entry: TrashEntry) => void;
	readonly onPreview: (entry: TrashEntry) => void;
};

export default function TrashResults({
	listing,
	filterText,
	isTypeFiltered,
	selected,
	onToggle,
	onRestore,
	onPreview,
}: TrashResultsProps): ReactElement {
	const { t } = useTranslation();

	if (listing.status === STATUS.loading) {
		return <LoadingRows />;
	}

	if (listing.status === STATUS.failed) {
		return (
			<StateMessage
				tone="alert"
				title={t('states.loadFailed')}
				text={t('states.loadFailedHint')}
				action={{ label: t('session.retry'), onClick: listing.retry }}
			/>
		);
	}

	if (listing.entries.length === 0 && filterText !== null) {
		return <StateMessage icon={SearchX} title={t('trash.noMatch', { text: filterText })} text={t('search.emptyHint')} />;
	}

	if (listing.entries.length === 0 && isTypeFiltered) {
		return <StateMessage icon={SearchX} title={t('views.typeEmpty')} text={t('views.typeEmptyHint')} />;
	}

	if (listing.entries.length === 0) {
		return <StateMessage icon={Trash2} title={t('trash.isEmpty')} text={t('trash.isEmptyHint', { days: TRASH_RETENTION_DAYS })} />;
	}

	return (
		<>
			<TrashList entries={listing.entries} selected={selected} onToggle={onToggle} onRestore={onRestore} onPreview={onPreview} />
			{listing.hasMore && <LoadMoreFooter isLoading={listing.isLoadingMore} onLoadMore={listing.loadMore} />}
		</>
	);
}
