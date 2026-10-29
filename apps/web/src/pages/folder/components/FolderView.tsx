import { FolderOpen } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ROUTES } from '@/app/routes';
import { fromNode } from '@/components/drive/driveItem';
import DriveItems, { type DriveItemsListing } from '@/components/drive/DriveItems';
import NodeDialogs from '@/components/drive/NodeDialogs';
import { useNodeActions, type NodeDialog } from '@/components/drive/useNodeActions';
import ViewModeToggle from '@/components/layout/ViewModeToggle';
import { useUploads } from '@/components/uploads/uploadsContext';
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
	const listing = useFolderChildren(folderId);
	const { enqueue } = useUploads();
	const [dialog, setDialog] = useState<NodeDialog | null>(null);
	const actions = useNodeActions(setDialog);
	const title = describeTitle(path);
	const fileDrop = useFileDrop((files) => enqueue(files, { folderId, folderName: title }));
	const isRoot = path.status === 'ready' && isRootFolder(path.folder);

	useDocumentTitle(title);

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
					{isRoot && <QuickAccess actions={actions} />}
					<DriveItems
						caption={t('folders.tableCaption', { name: title })}
						listing={toListing(listing)}
						actions={actions}
						hasLocation={false}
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
