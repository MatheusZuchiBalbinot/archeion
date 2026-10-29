import { FolderPlus, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import type { FileDto, FolderDto, NodeDto, NodeName } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { ROUTES } from '@/app/routes';
import { useToast } from '@/components/toast/toastContext';
import UploadPanel from '@/components/uploads/UploadPanel';
import { useUploads } from '@/components/uploads/uploadsContext';
import { isRootFolder } from '@/domain/folders';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

import { useFileDownload } from '../hooks/useFileDownload';
import { useFileDrop } from '../hooks/useFileDrop';
import { useFolderChildren } from '../hooks/useFolderChildren';
import { useFolderMutations } from '../hooks/useFolderMutations';
import { useFolderPath, type FolderPathState } from '../hooks/useFolderPath';
import { useMoveToTrash } from '../hooks/useMoveToTrash';
import FolderBreadcrumbs from './FolderBreadcrumbs';
import FolderChildrenSection from './FolderChildrenSection';
import MoveNodeDialog from './MoveNodeDialog';
import NameDialog from './NameDialog';
import type { NodeActions } from './NodeList';
import ShareDialog from './ShareDialog';

type FolderViewProps = {
	readonly folderId: string;
};

const ACTION_ICON_SIZE = 16;

type ActiveDialog = { type: 'create' } | { type: 'rename'; node: NodeDto } | { type: 'move'; node: NodeDto } | { type: 'share'; file: FileDto };

export default function FolderView({ folderId }: FolderViewProps): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const path = useFolderPath(folderId);
	const listing = useFolderChildren(folderId);
	const folderMutations = useFolderMutations();
	const { enqueue } = useUploads();
	const downloadFile = useFileDownload();
	const trashNode = useMoveToTrash();
	const fileInputRef = useRef<HTMLInputElement>(null);
	const [activeDialog, setActiveDialog] = useState<ActiveDialog | null>(null);
	const title = describeTitle(path);
	const fileDrop = useFileDrop(uploadTo);
	const nodeActions: NodeActions = {
		onRename: (node) => setActiveDialog({ type: 'rename', node }),
		onMove: (node) => setActiveDialog({ type: 'move', node }),
		onDownload: downloadFile,
		onTrash: trashNode,
		onShare: (file) => setActiveDialog({ type: 'share', file }),
	};

	useDocumentTitle(title);

	function closeDialog(): void {
		setActiveDialog(null);
	}

	function uploadTo(files: ReadonlyArray<File>): void {
		enqueue(files, { folderId, folderName: title });
	}

	function handleFilesChosen(event: ChangeEvent<HTMLInputElement>): void {
		uploadTo(Array.from(event.target.files ?? []));
		// Cleared so that choosing the same file again still fires a change.
		event.target.value = '';
	}

	async function handleCreate(name: NodeName): Promise<ApiResult<FolderDto>> {
		const result = await folderMutations.create({ parentId: folderId, name });

		if (result.ok) {
			closeDialog();
			showToast({ tone: 'success', message: t('folders.toasts.created', { name: result.data.name }) });
		}

		return result;
	}

	async function handleRename(node: NodeDto, name: NodeName): Promise<ApiResult<NodeDto>> {
		const result = await folderMutations.update(node.id, { name });

		if (result.ok) {
			closeDialog();
			showToast({ tone: 'success', message: t(`folders.toasts.renamed.${result.data.kind}`, { name: result.data.name }) });
		}

		return result;
	}

	async function handleMove(node: NodeDto, destinationId: string): Promise<ApiResult<NodeDto>> {
		const result = await folderMutations.update(node.id, { parentId: destinationId });

		if (result.ok) {
			closeDialog();
			showToast({ tone: 'success', message: t(`folders.toasts.moved.${result.data.kind}`, { name: result.data.name }) });
		}

		return result;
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
						<button type="button" className="button button-secondary" onClick={() => setActiveDialog({ type: 'create' })}>
							<FolderPlus size={ACTION_ICON_SIZE} aria-hidden="true" />
							{t('folders.newFolder')}
						</button>
						{/* The input stays hidden; the button opens the file picker, and both work from the keyboard. */}
						<button type="button" className="button" onClick={() => fileInputRef.current?.click()}>
							<Upload size={ACTION_ICON_SIZE} aria-hidden="true" />
							{t('uploads.choose')}
						</button>
						<input ref={fileInputRef} type="file" multiple hidden onChange={handleFilesChosen} />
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
					<UploadPanel currentFolderId={folderId} />
					<div className="card">
						<FolderChildrenSection caption={t('folders.tableCaption', { name: title })} listing={listing} actions={nodeActions} />
					</div>
				</div>
			)}
			{activeDialog?.type === 'create' && (
				<NameDialog
					title={t('folders.nameDialog.createTitle')}
					submitLabel={t('folders.nameDialog.submitCreate')}
					initialName=""
					onSubmit={handleCreate}
					onClose={closeDialog}
				/>
			)}
			{activeDialog?.type === 'rename' && (
				<NameDialog
					title={t(`folders.nameDialog.renameTitle.${activeDialog.node.kind}`)}
					submitLabel={t('folders.nameDialog.submitRename')}
					initialName={activeDialog.node.name}
					onSubmit={(name) => handleRename(activeDialog.node, name)}
					onClose={closeDialog}
				/>
			)}
			{activeDialog?.type === 'share' && <ShareDialog file={activeDialog.file} onClose={closeDialog} />}
			{activeDialog?.type === 'move' && (
				<MoveNodeDialog
					node={activeDialog.node}
					startAt={folderId}
					onMove={(destinationId) => handleMove(activeDialog.node, destinationId)}
					onClose={closeDialog}
				/>
			)}
		</>
	);
}
