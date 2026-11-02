import { SearchX, Trash2 } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { TRASH_RETENTION_DAYS, type TrashEntry } from '@archeion/shared';

import BusyButton from '@/components/ui/BusyButton/BusyButton';
import LoadingRows from '@/components/ui/LoadingRows/LoadingRows';
import StateMessage from '@/components/ui/StateMessage/StateMessage';

import TrashList from '../TrashList/TrashList';
import type { TrashListing } from '../useTrashListing/useTrashListing';

type TrashResultsProps = {
	readonly listing: TrashListing;
	// The part of a name the list is narrowed to, or null when it lists the whole trash.
	readonly filterText: string | null;
	readonly selected: ReadonlySet<string>;
	readonly onToggle: (entry: TrashEntry) => void;
	readonly onRestore: (entry: TrashEntry) => void;
};

/**
 * What the trash holds: loading, failed, empty (or nothing matching the filter) or its items.
 */
export default function TrashResults({ listing, filterText, selected, onToggle, onRestore }: TrashResultsProps): ReactElement {
	const { t } = useTranslation();

	if (listing.status === 'loading') {
		return <LoadingRows />;
	}

	if (listing.status === 'failed') {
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

	if (listing.entries.length === 0) {
		return <StateMessage icon={Trash2} title={t('trash.isEmpty')} text={t('trash.isEmptyHint', { days: TRASH_RETENTION_DAYS })} />;
	}

	return (
		<>
			<TrashList entries={listing.entries} selected={selected} onToggle={onToggle} onRestore={onRestore} />
			{listing.hasMore && (
				<div className="list-footer">
					<BusyButton className="button button-secondary" isBusy={listing.isLoadingMore} onClick={listing.loadMore}>
						{t('folders.loadMore')}
					</BusyButton>
				</div>
			)}
		</>
	);
}
