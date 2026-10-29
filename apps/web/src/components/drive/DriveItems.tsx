import type { LucideIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { useViewMode } from '@/components/layout/viewMode';

import type { DriveItem } from './driveItem';
import type { NodeActions } from './nodeActions';
import NodeGrid from './NodeGrid';
import NodeTable from './NodeTable';
import type { TableSorting } from './SortableHeader';
import StateMessage from './StateMessage';
import type { Selection } from './useSelection';

export type DriveItemsListing =
	| { status: 'loading' }
	| { status: 'failed'; retry: () => void }
	| { status: 'ready'; items: ReadonlyArray<DriveItem>; hasMore: boolean; isLoadingMore: boolean; loadMore: () => void };

export type EmptyState = {
	readonly icon: LucideIcon;
	readonly title: string;
	readonly text: string;
};

type DriveItemsProps = {
	readonly caption: string;
	readonly listing: DriveItemsListing;
	readonly actions: NodeActions;
	readonly hasLocation: boolean;
	readonly sorting: TableSorting | null;
	readonly selection: Selection | null;
	readonly empty: EmptyState;
};

/**
 * The items of a page, in the view the person picked (list or grid), with the loading, failed and
 * empty states around them and the button for the next page.
 */
export default function DriveItems({ caption, listing, actions, hasLocation, sorting, selection, empty }: DriveItemsProps): ReactElement {
	const { t } = useTranslation();
	const { viewMode } = useViewMode();

	if (listing.status === 'loading') {
		return (
			<p role="status" className="state muted">
				{t('folders.loading')}
			</p>
		);
	}

	if (listing.status === 'failed') {
		return <StateMessage tone="alert" title={t('folders.loadFailed')} action={{ label: t('session.retry'), onClick: listing.retry }} />;
	}

	if (listing.items.length === 0) {
		return <StateMessage icon={empty.icon} title={empty.title} text={empty.text} />;
	}

	const isGrid = viewMode === 'grid';

	return (
		<>
			{isGrid ? (
				<NodeGrid items={listing.items} actions={actions} selection={selection} />
			) : (
				<div className="card">
					<NodeTable caption={caption} items={listing.items} actions={actions} hasLocation={hasLocation} sorting={sorting} selection={selection} />
				</div>
			)}
			{listing.hasMore && (
				<div className="list-footer">
					<button type="button" className="button button-secondary" disabled={listing.isLoadingMore} onClick={listing.loadMore}>
						{t('folders.loadMore')}
					</button>
				</div>
			)}
		</>
	);
}
