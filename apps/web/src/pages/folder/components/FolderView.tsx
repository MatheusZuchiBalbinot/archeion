import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import type { FolderDto, NodeName } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { ROUTES } from '@/app/routes';
import { useToast } from '@/components/toast/toastContext';
import { isRootFolder } from '@/domain/folders';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

import { useFolderChildren, type FolderChildren } from '../hooks/useFolderChildren';
import { useFolderMutations } from '../hooks/useFolderMutations';
import { useFolderPath, type FolderPathState } from '../hooks/useFolderPath';
import FolderBreadcrumbs from './FolderBreadcrumbs';
import FolderList from './FolderList';
import FolderNameDialog from './FolderNameDialog';
import MoveFolderDialog from './MoveFolderDialog';

type FolderViewProps = {
	readonly folderId: string;
};

type ActiveDialog = { type: 'create' } | { type: 'rename'; folder: FolderDto } | { type: 'move'; folder: FolderDto };

type FolderChildrenSectionProps = {
	readonly listing: FolderChildren;
	readonly onRename: (folder: FolderDto) => void;
	readonly onMove: (folder: FolderDto) => void;
};

export default function FolderView({ folderId }: FolderViewProps): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const path = useFolderPath(folderId);
	const listing = useFolderChildren(folderId);
	const folderMutations = useFolderMutations();
	const [activeDialog, setActiveDialog] = useState<ActiveDialog | null>(null);
	const title = describeTitle(path);

	useDocumentTitle(title);

	function closeDialog(): void {
		setActiveDialog(null);
	}

	async function handleCreate(name: NodeName): Promise<ApiResult<FolderDto>> {
		const result = await folderMutations.create({ parentId: folderId, name });

		if (result.ok) {
			closeDialog();
			showToast({ tone: 'success', message: t('folders.toasts.created', { name: result.data.name }) });
		}

		return result;
	}

	async function handleRename(folder: FolderDto, name: NodeName): Promise<ApiResult<FolderDto>> {
		const result = await folderMutations.update(folder.id, { name });

		if (result.ok) {
			closeDialog();
			showToast({ tone: 'success', message: t('folders.toasts.renamed', { name: result.data.name }) });
		}

		return result;
	}

	async function handleMove(folder: FolderDto, destinationId: string): Promise<ApiResult<FolderDto>> {
		const result = await folderMutations.update(folder.id, { parentId: destinationId });

		if (result.ok) {
			closeDialog();
			showToast({ tone: 'success', message: t('folders.toasts.moved', { name: result.data.name }) });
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
			{path.status === 'ready' && <FolderBreadcrumbs path={path.items} />}
			{/* Always rendered, with a loading title at first, so focus can land on it right after navigating. */}
			<h1 tabIndex={-1}>{title}</h1>
			{path.status === 'notFound' && (
				<p>
					<Link to={ROUTES.home}>{t('notFound.backHome')}</Link>
				</p>
			)}
			{path.status === 'failed' && <p role="alert">{t('folders.loadFailed')}</p>}
			{path.status === 'ready' && (
				<>
					<div className="toolbar">
						<button type="button" className="button" onClick={() => setActiveDialog({ type: 'create' })}>
							{t('folders.newFolder')}
						</button>
					</div>
					<FolderChildrenSection
						listing={listing}
						onRename={(folder) => setActiveDialog({ type: 'rename', folder })}
						onMove={(folder) => setActiveDialog({ type: 'move', folder })}
					/>
				</>
			)}
			{activeDialog?.type === 'create' && (
				<FolderNameDialog
					title={t('folders.nameDialog.createTitle')}
					submitLabel={t('folders.nameDialog.submitCreate')}
					initialName=""
					onSubmit={handleCreate}
					onClose={closeDialog}
				/>
			)}
			{activeDialog?.type === 'rename' && (
				<FolderNameDialog
					title={t('folders.nameDialog.renameTitle')}
					submitLabel={t('folders.nameDialog.submitRename')}
					initialName={activeDialog.folder.name}
					onSubmit={(name) => handleRename(activeDialog.folder, name)}
					onClose={closeDialog}
				/>
			)}
			{activeDialog?.type === 'move' && (
				<MoveFolderDialog
					folder={activeDialog.folder}
					startAt={folderId}
					onMove={(destinationId) => handleMove(activeDialog.folder, destinationId)}
					onClose={closeDialog}
				/>
			)}
		</>
	);
}

function FolderChildrenSection({ listing, onRename, onMove }: FolderChildrenSectionProps): ReactElement {
	const { t } = useTranslation();

	if (listing.status === 'loading') {
		return <p role="status">{t('folders.loading')}</p>;
	}

	if (listing.status === 'failed') {
		return (
			<div role="alert">
				<p>{t('folders.loadFailed')}</p>
				<button type="button" className="button" onClick={listing.retry}>
					{t('session.retry')}
				</button>
			</div>
		);
	}

	if (listing.folders.length === 0) {
		return <p className="muted">{t('folders.empty')}</p>;
	}

	return (
		<>
			<FolderList folders={listing.folders} onRename={onRename} onMove={onMove} />
			{listing.hasMore && (
				<button type="button" className="button button-secondary" disabled={listing.isLoadingMore} onClick={listing.loadMore}>
					{t('folders.loadMore')}
				</button>
			)}
		</>
	);
}
