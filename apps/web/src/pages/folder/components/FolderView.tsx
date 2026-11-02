import { FolderOpen, FolderX, ListFilter } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FolderDto, NodeDto, NodeLocation, SortField } from '@archeion/shared';

import BulkBar from '@/components/drive/BulkBar';
import DetailsPanel, { type DetailsSubject } from '@/components/drive/DetailsPanel';
import { pickDetailsSubject } from '@/components/drive/detailsSubject';
import DetailsToggle from '@/components/drive/DetailsToggle';
import { fromNode } from '@/components/drive/driveItem';
import DriveItems, { type DriveItemsListing, type EmptyState } from '@/components/drive/DriveItems';
import GroupSelect from '@/components/drive/GroupSelect';
import NodeDialogs from '@/components/drive/NodeDialogs';
import type { TableSorting } from '@/components/drive/SortableHeader';
import SortSelect from '@/components/drive/SortSelect';
import StateMessage from '@/components/drive/StateMessage';
import { useBulkSelection, type BulkSelectionInput } from '@/components/drive/useBulkSelection';
import { useDetailsPanel } from '@/components/drive/useDetailsPanel';
import { useNodeActions, type NodeDialog } from '@/components/drive/useNodeActions';
import { useViewMode } from '@/components/drive/viewMode';
import ViewModeToggle from '@/components/drive/ViewModeToggle';
import { useSignedInUser } from '@/components/session/signedInUser';
import { useMarkOnLeave } from '@/components/spotlight/useMarkOnLeave';
import { useEscapeKey } from '@/components/ui/useEscapeKey';
import { useUploads } from '@/components/uploads/uploadsContext';
import { useUploadEntries } from '@/components/uploads/useUploadEntries';
import { ROUTES } from '@/constants/routes';
import { isFiltered } from '@/domain/childrenFilter';
import { nextOrder } from '@/domain/childrenOrder';
import { isRootFolder } from '@/domain/folders';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useFolderChildren, type FolderChildren } from '@/hooks/useFolderChildren';
import { useFolderPath, type FolderPathState } from '@/hooks/useFolderPath';

import { useFileDrop } from '../hooks/useFileDrop';
import { useFilePaste } from '../hooks/useFilePaste';
import { useFolderFilter } from '../hooks/useFolderFilter';
import FolderBreadcrumbs from './FolderBreadcrumbs';
import FolderFilterBar from './FolderFilterBar';
import FolderMoreActions from './FolderMoreActions';
import QuickAccess from './QuickAccess';

type FolderViewProps = {
	readonly folderId: string;
};

export default function FolderView({ folderId }: FolderViewProps): ReactElement {
	const { t } = useTranslation();
	const { rootFolderId } = useSignedInUser();
	const path = useFolderPath(folderId);
	// From the address, not from the path's answer: the root's heading and quick access are drawn
	// from the first frame instead of popping in and pushing the list down.
	const isRoot = folderId === rootFolderId;
	const { order, setOrder, groupBy } = useViewMode();
	const folderFilter = useFolderFilter();
	const isFiltering = isFiltered(folderFilter.filter);
	const listing = useFolderChildren(folderId, order, folderFilter.filter);
	const [dialog, setDialog] = useState<NodeDialog | null>(null);
	const details = useDetailsPanel();
	const actions = useNodeActions({ openDialog: setDialog, showDetails: details.show, items: listing.status === 'ready' ? listing.nodes : [] });
	const title = describeTitle(path);
	const uploadEntries = useUploadEntries();
	const { enqueue } = useUploads();
	const filePickerRef = useRef<HTMLInputElement>(null);
	const fileDrop = useFileDrop((files) => uploadEntries(files, { folderId, folderName: title }));

	const sorting: TableSorting = { order, onSort: handleSort };
	const bulkSelectionInput: BulkSelectionInput = {
		nodes: listing.status === 'ready' ? listing.nodes : [],
		// The panel and the dialogs take Escape before the selection.
		isDialogOpen: dialog !== null || details.isOpen,
		onMove: openMoveDialog,
		onCollect: (collecting) => setDialog({ type: 'collect', nodes: collecting }),
	};
	const { selection, selected, bulkBar } = useBulkSelection(bulkSelectionInput);
	const here = locationOf(path);
	const items = listing.status === 'ready' ? listing.nodes.map((node) => ({ ...fromNode(node), location: here })) : [];
	const folderSubject: DetailsSubject | null =
		path.status === 'ready' ? { kind: 'item', node: path.folder, location: parentLocationOf(path.items) } : null;
	const detailsSubject = pickDetailsSubject({ pickedId: details.pickedId, selected, items, fallback: folderSubject });

	useFilePaste({ folderId, folderName: title });
	useMarkOnLeave(path.status === 'ready' ? path.items.map((folder) => folder.id).reverse() : [folderId]);
	useDocumentTitle(isRoot || path.status === 'ready' ? title : null);
	useEscapeKey(details.isOpen && dialog === null, details.close);

	function handleSort(field: SortField): void {
		setOrder(nextOrder(order, field));
	}

	function describeEmpty(): EmptyState {
		if (isFiltering) {
			const action = { label: t('folders.filter.clear'), onClick: folderFilter.clear };

			return { icon: ListFilter, title: t('folders.filter.empty'), text: t('folders.filter.emptyHint'), action };
		}

		// Still inside the click, so the browser lets the hidden input open its picker.
		const action = { label: t('uploads.choose'), onClick: () => filePickerRef.current?.click() };

		return { icon: FolderOpen, title: t('folders.empty'), text: t('folders.emptyHint'), action };
	}

	function handleFilesPicked(event: ChangeEvent<HTMLInputElement>): void {
		enqueue(Array.from(event.target.files ?? []), { folderId, folderName: title });
		// Cleared so that choosing the same file again still fires a change.
		event.target.value = '';
	}

	function openMoveDialog(nodes: ReadonlyArray<NodeDto>): void {
		setDialog({ type: 'move', nodes });
	}

	function describeTitle(state: FolderPathState): string {
		if (state.status === 'notFound') {
			return t('folders.notFound');
		}

		if (isRoot) {
			return t('folders.rootName');
		}

		if (state.status !== 'ready') {
			return t('folders.loading');
		}

		return state.folder.name;
	}

	return (
		<>
			<div className="page-header">
				<div className="page-heading">
					{/* One line kept for the path, or the section at the root (where the path would only
					    repeat the heading), so the title stays put while the path arrives. */}
					<div className="page-kicker">
						{isRoot && <p className="page-eyebrow">{t('nav.sections.library')}</p>}
						{!isRoot && path.status === 'ready' && <FolderBreadcrumbs path={path.items} />}
					</div>
					{/* Always rendered, with a loading title at first, so focus can land on it right after navigating. */}
					<h1 tabIndex={-1} className="page-title">
						{title}
					</h1>
				</div>
				{(path.status === 'ready' || path.status === 'loading') && (
					<div className="page-actions">
						<SortSelect />
						<GroupSelect />
						<ViewModeToggle />
						<DetailsToggle details={details} />
						{path.status === 'ready' && (
							<FolderMoreActions
								onRequestFiles={() => setDialog({ type: 'requestFiles', folder: path.folder })}
								onRewind={() => setDialog({ type: 'rewind', folder: path.folder })}
							/>
						)}
					</div>
				)}
			</div>
			{path.status === 'notFound' && (
				<StateMessage
					icon={FolderX}
					title={t('folders.notFoundTitle')}
					text={t('folders.notFoundHint')}
					link={{ label: t('notFound.backHome'), to: ROUTES.home }}
				/>
			)}
			{path.status === 'failed' && (
				<StateMessage
					tone="alert"
					title={t('states.loadFailed')}
					text={t('states.loadFailedHint')}
					action={{ label: t('session.retry'), onClick: path.retry }}
				/>
			)}
			{path.status === 'ready' && (
				<div className="page-body" data-details={details.isOpen ? '' : undefined}>
					<div
						className="drop-target"
						// The list being replaced stays, dimmed, instead of blinking to a skeleton.
						data-stale={listing.status === 'ready' && listing.isStale ? '' : undefined}
						aria-busy={listing.status === 'ready' && listing.isStale}
						data-dragging={fileDrop.isDragging ? '' : undefined}
						onDragEnter={fileDrop.onDragEnter}
						onDragOver={fileDrop.onDragOver}
						onDragLeave={fileDrop.onDragLeave}
						onDrop={fileDrop.onDrop}
					>
						{bulkBar !== null && <BulkBar {...bulkBar} />}
						<FolderFilterBar folderFilter={folderFilter} />
						{/* Quick access is the whole drive's: it would only push a narrowed list down. */}
						{isRoot && !isFiltering && <QuickAccess actions={actions} />}
						<DriveItems
							caption={t('folders.tableCaption', { name: title })}
							listing={toListing(listing)}
							actions={actions}
							extraColumns={[]}
							sorting={sorting}
							selection={selection}
							empty={describeEmpty()}
							groupBy={groupBy}
						/>
					</div>
					{details.isOpen && <DetailsPanel subject={detailsSubject} actions={actions} onClose={details.close} />}
				</div>
			)}
			<NodeDialogs dialog={dialog} onClose={() => setDialog(null)} />
			<input ref={filePickerRef} type="file" multiple hidden onChange={handleFilesPicked} />
		</>
	);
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
