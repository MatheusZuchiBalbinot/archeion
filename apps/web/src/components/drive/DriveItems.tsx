import type { LucideIcon } from 'lucide-react';
import { useRef, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { useViewMode, type ViewMode } from '@/components/layout/viewMode';
import { useSpotlightReveal } from '@/components/spotlight/useSpotlightReveal';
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
import VirtualNodeTable from './VirtualNodeTable';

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
	readonly onNearEnd: (() => void) | null;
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

// From here on, the list view draws only the rows near the screen.
const VIRTUAL_FROM_ITEMS = 100;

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
	// A long list asks for its next page by itself as its end comes near; the button stays for the keyboard.
	const onNearEnd = listing.hasMore && !listing.isLoadingMore ? listing.loadMore : null;
	const itemsView: ItemsViewProps = { caption, groups, actions, extraColumns, sorting, selection, layout: viewMode, onNearEnd };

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
function ItemsView({ caption, groups, actions, extraColumns, sorting, selection, layout, onNearEnd }: ItemsViewProps): ReactElement {
	const containerRef = useRef<HTMLDivElement>(null);
	const revealRef = useRef<((nodeId: string) => void) | null>(null);
	// In the order on screen, group after group.
	const items = groups.flatMap((group) => group.items);
	const isLong = items.length >= VIRTUAL_FROM_ITEMS;
	const keyboard: ListKeyboardInput = { items, actions, selection, layout, reveal: (nodeId) => revealRef.current?.(nodeId) };
	const tableProps = { caption, groups, actions, extraColumns, sorting, selection };

	useListKeyboard(containerRef, keyboard);
	useSpotlightReveal({ containerRef, listedIds: items.map((item) => item.node.id), revealRef });

	return (
		<div ref={containerRef} className="items-view">
			{layout === 'grid' ? (
				<NodeGrid groups={groups} actions={actions} selection={selection} />
			) : (
				<div className="card">
					{isLong ? <VirtualNodeTable {...tableProps} revealRef={revealRef} onNearEnd={onNearEnd} /> : <NodeTable {...tableProps} />}
				</div>
			)}
		</div>
	);
}
