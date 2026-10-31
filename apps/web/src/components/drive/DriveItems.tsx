import type { LucideIcon } from 'lucide-react';
import { useRef, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { useViewMode, type ViewMode } from '@/components/layout/viewMode';
import BusyButton from '@/components/ui/BusyButton';
import { groupItems, type GroupBy, type GroupItemsInput, type ItemGroup } from '@/domain/itemGroups';
import { useNow } from '@/hooks/useNow';

import type { DriveItem, ExtraColumn } from './driveItem';
import LoadingRows from './LoadingRows';
import type { NodeActions } from './nodeActions';
import NodeGrid from './NodeGrid';
import NodeTable from './NodeTable';
import type { TableSorting } from './SortableHeader';
import StateMessage, { type StateAction } from './StateMessage';
import { useListKeyboard, type ListKeyboardInput } from './useListKeyboard';
import type { Selection } from './useSelection';

export type DriveItemsListing =
	| { status: 'loading' }
	| { status: 'failed'; retry: () => void }
	| { status: 'ready'; items: ReadonlyArray<DriveItem>; hasMore: boolean; isLoadingMore: boolean; loadMore: () => void };

export type EmptyState = {
	readonly icon: LucideIcon;
	readonly title: string;
	readonly text: string;
	readonly action?: StateAction;
};

type ItemsViewProps = {
	readonly caption: string;
	readonly groups: ReadonlyArray<ItemGroup<DriveItem>>;
	readonly actions: NodeActions;
	readonly extraColumns: ReadonlyArray<ExtraColumn>;
	readonly sorting: TableSorting | null;
	readonly selection: Selection | null;
	readonly layout: ViewMode;
};

type DriveItemsProps = {
	readonly caption: string;
	readonly listing: DriveItemsListing;
	readonly actions: NodeActions;
	readonly extraColumns: ReadonlyArray<ExtraColumn>;
	readonly sorting: TableSorting | null;
	readonly selection: Selection | null;
	readonly empty: EmptyState;
	// The pages that offer grouping pass the person's choice; short lists pass 'none'.
	readonly groupBy: GroupBy;
};

/**
 * The items of a page, in the view the person picked (list or grid), with the loading, failed and
 * empty states around them and the button for the next page.
 */
export default function DriveItems({ caption, listing, actions, extraColumns, sorting, selection, empty, groupBy }: DriveItemsProps): ReactElement {
	const { t } = useTranslation();
	const { viewMode } = useViewMode();
	const now = useNow();

	if (listing.status === 'loading') {
		return <LoadingRows />;
	}

	if (listing.status === 'failed') {
		const retry = { label: t('session.retry'), onClick: listing.retry };

		return <StateMessage tone="alert" title={t('states.loadFailed')} text={t('states.loadFailedHint')} action={retry} />;
	}

	if (listing.items.length === 0) {
		return <StateMessage icon={empty.icon} title={empty.title} text={empty.text} action={empty.action} />;
	}

	const groupInput: GroupItemsInput<DriveItem> = { items: listing.items, by: groupBy, nodeOf: (item) => item.node, now };
	const groups = groupItems(groupInput);
	const itemsView: ItemsViewProps = { caption, groups, actions, extraColumns, sorting, selection, layout: viewMode };

	return (
		<>
			<ItemsView {...itemsView} />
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

// The items in the picked layout, with the keyboard that moves through them and acts on them.
function ItemsView({ caption, groups, actions, extraColumns, sorting, selection, layout }: ItemsViewProps): ReactElement {
	const containerRef = useRef<HTMLDivElement>(null);
	// In the order on screen, group after group.
	const items = groups.flatMap((group) => group.items);
	const keyboard: ListKeyboardInput = { items, actions, selection, layout };

	useListKeyboard(containerRef, keyboard);

	return (
		<div ref={containerRef} className="items-view">
			{layout === 'grid' ? (
				<NodeGrid groups={groups} actions={actions} selection={selection} />
			) : (
				<div className="card">
					<NodeTable caption={caption} groups={groups} actions={actions} extraColumns={extraColumns} sorting={sorting} selection={selection} />
				</div>
			)}
		</div>
	);
}
