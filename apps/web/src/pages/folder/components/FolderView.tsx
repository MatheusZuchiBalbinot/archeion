import { FolderOpen } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import type { SortField } from '@archeion/shared';

import { ROUTES } from '@/app/routes';
import BulkBar from '@/components/drive/BulkBar';
import { fromNode } from '@/components/drive/driveItem';
import DriveItems, { type DriveItemsListing } from '@/components/drive/DriveItems';
import NodeDialogs from '@/components/drive/NodeDialogs';
import type { TableSorting } from '@/components/drive/SortableHeader';
import SortSelect from '@/components/drive/SortSelect';
import { useBulkActions } from '@/components/drive/useBulkActions';
import { useNodeActions, type NodeDialog } from '@/components/drive/useNodeActions';
import { useSelection } from '@/components/drive/useSelection';
import { useViewMode } from '@/components/layout/viewMode';
import ViewModeToggle from '@/components/layout/ViewModeToggle';
import { useEscapeKey } from '@/components/ui/useEscapeKey';
import { useUploads } from '@/components/uploads/uploadsContext';
import { nextOrder } from '@/domain/childrenOrder';
import { isRootFolder } from '@/domain/folders';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useFolderChildren, type FolderChildren } from '@/hooks/useFolderChildren';
import { useFolderPath, type FolderPathState } from '@/hooks/useFolderPath';

import { useFileDrop } from '../hooks/useFileDrop';
import FolderBreadcrumbs from './FolderBreadcrumbs';
import QuickAccess from './QuickAccess';

type FolderViewProps = {
	readonly folderId: string;
};

export default function FolderView({ folderId }: FolderViewProps): ReactElement {
	const { t } = useTranslation();
	const path = useFolderPath(folderId);
	const { order, setOrder } = useViewMode();
	const listing = useFolderChildren(folderId, order);
	const { enqueue } = useUploads();
	const [dialog, setDialog] = useState<NodeDialog | null>(null);
	const actions = useNodeActions(setDialog);
	const title = describeTitle(path);
	const fileDrop = useFileDrop((files) => enqueue(files, { folderId, folderName: title }));
	const isRoot = path.status === 'ready' && isRootFolder(path.folder);

	const sorting: TableSorting = { order, onSort: handleSort };
	const { selection, selected, clear } = useSelection(listing.status === 'ready' ? listing.nodes : []);
	const bulkActions = useBulkActions();
	const hasSelection = selected.length > 0;

	// Escape clears the selection, unless a dialog is open: then Escape is the dialog's.
	useEscapeKey(hasSelection && dialog === null, clear);

	useDocumentTitle(title);

	function handleSort(field: SortField): void {
		setOrder(nextOrder(order, field));
	}

	async function starSelected(): Promise<void> {
		await bulkActions.starAll(selected);
		clear();
	}

	async function trashSelected(): Promise<void> {
		await bulkActions.trashAll(selected);
		clear();
	}

	function describeTitle(state: FolderPathState): string {
		if (state.status === 'notFound') {
			return t('folders.notFound');
		}

		if (state.status !== 'ready') {
			return t('folders.loading');
		}

		return isRootFolder(state.folder) ? t('folders.rootName') : state.folder.name;
	}

	return (
		<>
			<div className="page-header">
				<div className="page-heading">
					{/* At the root the path would only repeat the heading. */}
					{path.status === 'ready' && path.items.length > 1 && <FolderBreadcrumbs path={path.items} />}
					{/* Always rendered, with a loading title at first, so focus can land on it right after navigating. */}
					<h1 tabIndex={-1} className="page-title">
						{title}
					</h1>
				</div>
				{path.status === 'ready' && (
					<div className="page-actions">
						<SortSelect />
						<ViewModeToggle />
					</div>
				)}
			</div>
			{path.status === 'notFound' && (
				<p>
					<Link to={ROUTES.home}>{t('notFound.backHome')}</Link>
				</p>
			)}
			{path.status === 'failed' && <p role="alert">{t('folders.loadFailed')}</p>}
			{path.status === 'ready' && (
				<div
					className="drop-target"
					data-dragging={fileDrop.isDragging ? '' : undefined}
					onDragEnter={fileDrop.onDragEnter}
					onDragOver={fileDrop.onDragOver}
					onDragLeave={fileDrop.onDragLeave}
					onDrop={fileDrop.onDrop}
				>
					{hasSelection && (
						<BulkBar
							selected={selected}
							onStar={() => void starSelected()}
							onMove={() => setDialog({ type: 'move', nodes: selected })}
							onTrash={() => void trashSelected()}
							onClear={clear}
						/>
					)}
					{isRoot && <QuickAccess actions={actions} />}
					<DriveItems
						caption={t('folders.tableCaption', { name: title })}
						listing={toListing(listing)}
						actions={actions}
						hasLocation={false}
						sorting={sorting}
						selection={selection}
						empty={{ icon: FolderOpen, title: t('folders.empty'), text: t('folders.emptyHint') }}
					/>
				</div>
			)}
			<NodeDialogs dialog={dialog} onClose={() => setDialog(null)} />
		</>
	);
}

function toListing(listing: FolderChildren): DriveItemsListing {
	if (listing.status !== 'ready') {
		return listing;
	}

	const { nodes, ...rest } = listing;

	return { ...rest, items: nodes.map(fromNode) };
}
