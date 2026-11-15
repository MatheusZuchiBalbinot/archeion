import type { LucideIcon } from 'lucide-react';
import { useRef, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { NodeDto } from '@archeion/shared';

import LoadingRows from '@/components/ui/feedback/loadingRows/LoadingRows';
import LoadMoreFooter from '@/components/ui/feedback/loadMoreFooter/LoadMoreFooter';
import StateMessage, { type StateAction } from '@/components/ui/feedback/stateMessage/StateMessage';
import { STATUS, VIEW_MODE } from '@/constants/archeion';
import type { DriveItem, ExtraColumn } from '@/features/items/driveItem';
import { useItemActions } from '@/features/items/nodeActionsContext';
import { useSpotlightReveal } from '@/features/items/spotlight/useSpotlightReveal';
import { SelectionContext } from '@/features/selection/selectionContext';
import { useBulkActions } from '@/features/selection/useBulkActions';
import type { Selection } from '@/features/selection/useSelection';
import { groupItems, type GroupBy, type GroupItemsInput, type ItemGroup } from '@/features/viewMode/itemGroups/itemGroups';
import { useViewMode, type ViewMode } from '@/features/viewMode/viewMode';
import { useNow } from '@/hooks/useNow';

import NodeGrid from '../nodeGrid/NodeGrid';
import NodeTable from '../nodeTable/NodeTable';
import type { TableSorting } from '../sortableHeader/SortableHeader';
import VirtualNodeTable from '../VirtualNodeTable';
import styles from './DriveItems.module.css';
import { useListKeyboard, type ListKeyboardInput } from './useListKeyboard';

export type DriveItemsListing =
	| { status: 'loading' }
	| { status: 'failed'; retry: () => void }
	| { status: 'ready'; items: ReadonlyArray<DriveItem>; hasMore: boolean; isLoadingMore: boolean; loadMore: () => void };

export type EmptyState = {
	readonly icon: LucideIcon;
	readonly title: string;
	readonly text: string;
	readonly action?: StateAction;
	readonly moreActions?: ReadonlyArray<StateAction>;
};

type ItemsViewProps = {
	readonly caption: string;
	readonly groups: ReadonlyArray<ItemGroup<DriveItem>>;
	readonly extraColumns: ReadonlyArray<ExtraColumn>;
	readonly sorting: TableSorting | null;
	readonly selection: Selection | null;
	readonly layout: ViewMode;
	readonly onNearEnd: (() => void) | null;
};

type DriveItemsProps = {
	readonly caption: string;
	readonly listing: DriveItemsListing;
	readonly extraColumns: ReadonlyArray<ExtraColumn>;
	readonly sorting: TableSorting | null;
	readonly selection: Selection | null;
	// Asked for only when the list is empty: a folder's says the largest file it takes, and that size
	// is a page's first number (see `loadLocaleData`).
	readonly empty: () => EmptyState;
	// The pages that offer grouping pass the person's choice; short lists pass 'none'.
	readonly groupBy: GroupBy;
};

// From here on, the list view draws only the rows near the screen.
const VIRTUAL_FROM_ITEMS = 100;

export default function DriveItems({ caption, listing, extraColumns, sorting, selection, empty, groupBy }: DriveItemsProps): ReactElement {
	const { t } = useTranslation();
	const { viewMode } = useViewMode();
	const now = useNow();

	if (listing.status === STATUS.loading) {
		return <LoadingRows />;
	}

	if (listing.status === STATUS.failed) {
		const retry = { label: t('session.retry'), onClick: listing.retry };

		return <StateMessage tone="alert" title={t('states.loadFailed')} text={t('states.loadFailedHint')} action={retry} />;
	}

	if (listing.items.length === 0) {
		const state = empty();

		return <StateMessage icon={state.icon} title={state.title} text={state.text} action={state.action} moreActions={state.moreActions} />;
	}

	const groupInput: GroupItemsInput<DriveItem> = { items: listing.items, by: groupBy, nodeOf: (item) => item.node, now };
	const groups = groupItems(groupInput);
	// A long list asks for its next page by itself as its end comes near; the button stays for the keyboard.
	const onNearEnd = listing.hasMore && !listing.isLoadingMore ? listing.loadMore : null;
	const itemsView: ItemsViewProps = { caption, groups, extraColumns, sorting, selection, layout: viewMode, onNearEnd };

	return (
		<>
			<ItemsView {...itemsView} />
			{listing.hasMore && <LoadMoreFooter isLoading={listing.isLoadingMore} onLoadMore={listing.loadMore} />}
		</>
	);
}

// The items in the picked layout, with the keyboard that moves through them and acts on them.
function ItemsView({ caption, groups, extraColumns, sorting, selection, layout, onNearEnd }: ItemsViewProps): ReactElement {
	const actions = useItemActions();
	const bulkActions = useBulkActions();
	const containerRef = useRef<HTMLDivElement>(null);
	const revealRef = useRef<((nodeId: string) => void) | null>(null);
	// In the order on screen, group after group.
	const items = groups.flatMap((group) => group.items);
	const isLong = items.length >= VIRTUAL_FROM_ITEMS;
	const keyboard: ListKeyboardInput = {
		items,
		actions,
		selection,
		layout,
		reveal: (nodeId) => revealRef.current?.(nodeId),
		trashMany: (nodes) => void trashAndLetGo(nodes),
	};
	const tableProps = { caption, groups, extraColumns, sorting, selection };

	// As the bar's button does: the trashed items leave the selection, so an Undo brings them back unselected.
	async function trashAndLetGo(nodes: ReadonlyArray<NodeDto>): Promise<void> {
		await bulkActions.trashAll(nodes);
		selection?.clear();
	}

	useListKeyboard(containerRef, keyboard);
	useSpotlightReveal({ containerRef, listedIds: items.map((item) => item.node.id), revealRef });

	return (
		<SelectionContext value={selection}>
			<div ref={containerRef} className={styles.itemsView}>
				{layout === VIEW_MODE.grid ? (
					<NodeGrid groups={groups} />
				) : (
					<div className="card">
						{isLong ? <VirtualNodeTable {...tableProps} revealRef={revealRef} onNearEnd={onNearEnd} /> : <NodeTable {...tableProps} />}
					</div>
				)}
			</div>
		</SelectionContext>
	);
}
