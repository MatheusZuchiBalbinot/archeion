import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { FolderDto, NodeDto, NodeLocation, SortField } from '@archeion/shared';

import type { DetailsSubject } from '@/components/details/DetailsPanel/DetailsPanel';
import { pickDetailsSubject } from '@/components/details/detailsSubject/detailsSubject';
import { useDetailsPanel, type DetailsPanel } from '@/components/details/useDetailsPanel/useDetailsPanel';
import type { DriveItemsListing } from '@/components/drive/DriveItems/DriveItems';
import type { TableSorting } from '@/components/drive/SortableHeader/SortableHeader';
import { fromNode } from '@/components/nodes/driveItem/driveItem';
import type { NodeActions } from '@/components/nodes/nodeActions/nodeActions';
import { useFolderChildren, type FolderChildren } from '@/components/nodes/useFolderChildren/useFolderChildren';
import { useFolderPath, type FolderPathState } from '@/components/nodes/useFolderPath/useFolderPath';
import { useNodeActions, type NodeDialog } from '@/components/nodes/useNodeActions/useNodeActions';
import type { BulkBarProps } from '@/components/selection/BulkBar/BulkBar';
import { useBulkSelection, type BulkSelectionInput } from '@/components/selection/useBulkSelection/useBulkSelection';
import type { Selection } from '@/components/selection/useSelection/useSelection';
import { useSignedInUser } from '@/components/session/signedInUser/signedInUser';
import { useViewMode } from '@/components/viewMode/viewMode/viewMode';
import { isFiltered } from '@/domain/folders/childrenFilter';
import { nextOrder } from '@/domain/folders/childrenOrder';
import { isRootFolder } from '@/domain/folders/folders';
import type { GroupBy } from '@/domain/items/itemGroups';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useEscapeKey } from '@/hooks/useEscapeKey';

import { useFolderFilter, type FolderFilter } from '../useFolderFilter/useFolderFilter';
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
	readonly openDialog: (dialog: NodeDialog) => void;
	readonly closeDialog: () => void;
	readonly details: DetailsPanel;
	readonly detailsSubject: DetailsSubject | null;
	readonly actions: NodeActions;
	readonly selection: Selection;
	readonly bulkBar: BulkBarProps | null;
};

/**
 * Everything a folder's page shows and does, apart from how it is drawn: where the folder is, what
 * it holds as filtered and sorted, the item the panel describes, the selection and the dialogs.
 */
export function useFolderPage(folderId: string): FolderPage {
	const { t } = useTranslation();
	const { rootFolderId } = useSignedInUser();
	const path = useFolderPath(folderId);
	const isRoot = folderId === rootFolderId;
	const { order, setOrder, groupBy } = useViewMode();
	const folderFilter = useFolderFilter();
	const listing = useFolderChildren(folderId, order, folderFilter.filter);
	const nodes = listing.status === 'ready' ? listing.nodes : [];
	const [dialog, setDialog] = useState<NodeDialog | null>(null);
	const details = useDetailsPanel();
	const actions = useNodeActions({ openDialog: setDialog, showDetails: details.show, items: nodes });
	const title = folderTitleOf(path, isRoot, t);
	const bulkSelectionInput: BulkSelectionInput = {
		nodes,
		// The panel and the dialogs take Escape before the selection.
		isDialogOpen: dialog !== null || details.isOpen,
		onMove: (moving: ReadonlyArray<NodeDto>) => setDialog({ type: 'move', nodes: moving }),
		onCollect: (collecting) => setDialog({ type: 'collect', nodes: collecting }),
	};
	const { selection, selected, bulkBar } = useBulkSelection(bulkSelectionInput);
	const here = locationOf(path);
	const located = nodes.map((node) => ({ ...fromNode(node), location: here }));
	const folderSubject: DetailsSubject | null =
		path.status === 'ready' ? { kind: 'item', node: path.folder, location: parentLocationOf(path.items) } : null;
	const detailsSubject = pickDetailsSubject({ pickedId: details.pickedId, selected, items: located, fallback: folderSubject });

	useMarkOnLeave(path.status === 'ready' ? path.items.map((folder) => folder.id).reverse() : [folderId]);
	useDocumentTitle(isRoot || path.status === 'ready' ? title : null);
	useEscapeKey(details.isOpen && dialog === null, details.close);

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
		openDialog: setDialog,
		closeDialog: () => setDialog(null),
		details,
		detailsSubject,
		actions,
		selection,
		bulkBar,
	};
}

function folderTitleOf(path: FolderPathState, isRoot: boolean, t: TFunction): string {
	if (path.status === 'notFound') {
		return t('folders.notFound');
	}

	if (isRoot) {
		return t('folders.rootName');
	}

	if (path.status !== 'ready') {
		return t('folders.loading');
	}

	return path.folder.name;
}

// The folder on screen, as the location of the items in it.
function locationOf(path: FolderPathState): NodeLocation | null {
	if (path.status !== 'ready') {
		return null;
	}

	return { id: path.folder.id, name: path.folder.name, isRoot: isRootFolder(path.folder) };
}

// Where the folder on screen is: its parent, or nowhere for the root.
function parentLocationOf(pathItems: ReadonlyArray<FolderDto>): NodeLocation | null {
	const parent = pathItems.at(-2);

	if (parent === undefined) {
		return null;
	}

	return { id: parent.id, name: parent.name, isRoot: isRootFolder(parent) };
}

function toListing(listing: FolderChildren): DriveItemsListing {
	if (listing.status !== 'ready') {
		return listing;
	}

	const { hasMore, isLoadingMore, loadMore } = listing;

	return { status: 'ready', items: listing.nodes.map(fromNode), hasMore, isLoadingMore, loadMore };
}
