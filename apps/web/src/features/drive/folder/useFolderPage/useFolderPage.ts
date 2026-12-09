import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import type { FolderDto, NodeDto, NodeId, NodeLocation, SortField } from '@archeion/shared';

import { STATUS } from '@/constants/archeion';
import { isFiltered } from '@/domain/folders/childrenFilter';
import { nextOrder } from '@/domain/folders/childrenOrder';
import type { DetailsSubject } from '@/features/details/detailsPanel/DetailsPanel';
import { pickDetailsSubject } from '@/features/details/detailsSubject/detailsSubject';
import { useDetailsPanel, type DetailsPanel } from '@/features/details/useDetailsPanel';
import {
	childCountsOf,
	useFolderChildren,
	type FolderChildren,
} from '@/features/items/data/useFolderChildren/useFolderChildren';
import { useFolderPath, type FolderPathState } from '@/features/items/data/useFolderPath';
import { fromListedNode, fromNode } from '@/features/items/driveItem';
import { locationOfFolder } from '@/features/items/folders';
import type { NodeActions } from '@/features/items/nodeActions';
import {
	useNodeActions,
	type NodeDialog,
	type NodeDialogRequest,
} from '@/features/items/useNodeActions/useNodeActions';
import { usePageDialog } from '@/features/items/useNodeActions/usePageDialog';
import type { BulkBarProps } from '@/features/selection/BulkBar';
import { useBulkSelection } from '@/features/selection/useBulkSelection';
import type { Selection } from '@/features/selection/useSelection/useSelection';
import { useSignedInUser } from '@/features/session/signedInUser';
import type { GroupBy } from '@/features/viewMode/itemGroups/itemGroups';
import { useViewMode } from '@/features/viewMode/viewMode';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useEscapeKey } from '@/hooks/useEscapeKey';

import type { DriveItemsListing } from '../../driveItems/DriveItems';
import type { TableSorting } from '../../sortableHeader/SortableHeader';
import { useFolderFilter, type FolderFilter } from '../useFolderFilter';
import { useForgetUnlessGoingUp } from './useForgetUnlessGoingUp';
import { useMarkOnLeave } from './useMarkOnLeave';

export type FolderPage = {
	readonly path: FolderPathState;
	// From the address, not from the path's answer: the root's heading and quick access are drawn
	// from the first frame instead of popping in and pushing the list down.
	readonly isRoot: boolean;
	readonly title: string;
	readonly listing: FolderChildren;
	readonly items: DriveItemsListing;
	readonly folderFilter: FolderFilter;
	readonly isFiltering: boolean;
	readonly sorting: TableSorting;
	readonly groupBy: GroupBy;
	readonly dialog: NodeDialog | null;
	readonly openDialog: (dialog: NodeDialogRequest) => void;
	readonly closeDialog: () => void;
	readonly details: DetailsPanel;
	readonly detailsSubject: DetailsSubject | null;
	readonly actions: NodeActions;
	readonly selection: Selection;
	readonly bulkBar: BulkBarProps | null;
};

/**
 * Apart from how it is drawn: where the folder is, what it holds as filtered and sorted, the item the panel describes,
 * the selection and the dialogs.
 */
export function useFolderPage(folderId: NodeId): FolderPage {
	const { t } = useTranslation();
	const { rootFolderId } = useSignedInUser();
	const path = useFolderPath(folderId);
	const isRoot = folderId === rootFolderId;
	const { order, setOrder, groupBy } = useViewMode();
	const folderFilter = useFolderFilter();
	const listing = useFolderChildren(folderId, order, folderFilter.filter);
	const nodes = listing.status === STATUS.ready ? listing.items : [];
	const details = useDetailsPanel();
	const { dialog, openDialog, closeDialog } = usePageDialog({ items: nodes, claimsUnowned: true });
	const actions = useNodeActions({ openDialog, showDetails: details.show, items: nodes, listedFolderId: folderId });
	const title = folderTitleOf(path, isRoot, t);
	const hasMorePages = listing.status === STATUS.ready && listing.hasMore;
	const { selection, selected, bulkBar } = useBulkSelection({
		nodes,
		// The panel and the dialogs take Escape before the selection.
		isDialogOpen: dialog !== null || details.isOpen,
		onMove: (moving: ReadonlyArray<NodeDto>) => openDialog({ type: 'move', nodes: moving }),
		onCollect: (collecting) => openDialog({ type: 'collect', nodes: collecting }),
		loadAll: hasMorePages ? loadAllIds : null,
	});
	const here = locationOf(path);
	const located = nodes.map((node) => ({ ...fromNode(node), location: here }));
	const folderSubject: DetailsSubject | null =
		path.status === STATUS.ready ? { kind: 'item', node: path.folder, location: parentLocationOf(path.items) } : null;
	const detailsSubject = pickDetailsSubject({
		pickedId: details.pickedId,
		selected,
		items: located,
		fallback: folderSubject,
	});

	useMarkOnLeave(path.status === STATUS.ready ? path.items.map((folder) => folder.id).reverse() : [folderId]);
	useForgetUnlessGoingUp();
	useDocumentTitle(isRoot || path.status === STATUS.ready ? title : null);
	useEscapeKey(details.isOpen && dialog === null, details.close);

	async function loadAllIds(): Promise<ReadonlyArray<string>> {
		const all = listing.status === STATUS.ready ? await listing.loadAll() : [];

		return all.map((node) => node.id);
	}

	function handleSort(field: SortField): void {
		setOrder(nextOrder(order, field));
	}

	return {
		path,
		isRoot,
		title,
		listing,
		items: toListing(listing),
		folderFilter,
		isFiltering: isFiltered(folderFilter.filter),
		sorting: { order, onSort: handleSort },
		groupBy,
		dialog,
		openDialog,
		closeDialog: () => closeDialog(),
		details,
		detailsSubject,
		actions,
		selection,
		bulkBar,
	};
}

function folderTitleOf(path: FolderPathState, isRoot: boolean, t: TFunction): string {
	if (path.status === STATUS.notFound) {
		return t('folders.notFound');
	}

	if (isRoot) {
		return t('folders.rootName');
	}

	if (path.status !== STATUS.ready) {
		return t('folders.loading');
	}

	return path.folder.name;
}

function locationOf(path: FolderPathState): NodeLocation | null {
	if (path.status !== STATUS.ready) {
		return null;
	}

	return locationOfFolder(path.folder);
}

// Where the folder on screen is: its parent, or nowhere for the root.
function parentLocationOf(pathItems: ReadonlyArray<FolderDto>): NodeLocation | null {
	const parent = pathItems.at(-2);

	if (parent === undefined) {
		return null;
	}

	return locationOfFolder(parent);
}

function toListing(listing: FolderChildren): DriveItemsListing {
	if (listing.status !== STATUS.ready) {
		return listing;
	}

	const { hasMore, isLoadingMore, loadMore } = listing;
	const childCounts = childCountsOf(listing.pages);

	return {
		status: 'ready',
		items: listing.items.map((node) => fromListedNode(node, childCounts)),
		hasMore,
		isLoadingMore,
		loadMore,
	};
}
