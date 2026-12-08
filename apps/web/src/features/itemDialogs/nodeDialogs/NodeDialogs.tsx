import { lazy, Suspense, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FolderColor, FolderDto, NodeDto, NodeId, NodeName } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { setFolderColor } from '@/api/drive/foldersApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useApiMutation, type ApiMutationOptions } from '@/api/useApiMutation';
import { useToast, type ToastInput } from '@/components/toast/toastContext';
import { DIALOG, FAILURE_DISPLAY } from '@/constants/archeion';
import { colored, updateNodes } from '@/domain/drive/cachePatch';
import { useFileDownload } from '@/features/items/data/useFileDownload';
import { useFolderMutations } from '@/features/items/data/useFolderMutations';
import { useGoTo } from '@/features/items/data/useGoTo';
import { useUndo } from '@/features/items/data/useUndo';
import { keepFocusThroughRemovalOf } from '@/features/items/focusAfterRemoval';
import { isRootFolder } from '@/features/items/folders';
import type { NodeDialog } from '@/features/items/useNodeActions/useNodeActions';
import FolderAlbumDialog from '@/features/links/FolderAlbumDialog';
import FolderLinkDialog from '@/features/links/FolderLinkDialog';
import ShareDialog from '@/features/links/ShareDialog';
import UploadLinkDialog from '@/features/links/UploadLinkDialog';
import type FilePreviewComponent from '@/features/preview/filePreview/FilePreview';
import { useBulkActions } from '@/features/selection/useBulkActions';
import { assertUnreachable } from '@/lib/assertUnreachable';

import CollectionPickerDialog from '../collectionPickerDialog/CollectionPickerDialog';
import FolderColorDialog from '../folderColorDialog/FolderColorDialog';
import MoveNodeDialog from '../MoveNodeDialog';
import NameDialog from '../NameDialog';
import { renameSelectionEnd } from '../renameSelection/renameSelection';
import RewindDialog from '../rewindDialog/RewindDialog';
import VersionsDialog from '../VersionsDialog';
import { usePreloadOnFirstInteraction } from './usePreloadOnFirstInteraction';

// The preview brings the readers of Markdown, images and text with it: loaded apart from the page,
// and fetched at the first interaction so opening a file does not wait for it.
const FilePreview = lazy(loadFilePreview);

type ColorInput = {
	readonly folder: FolderDto;
	readonly color: FolderColor | null;
};

type NodeDialogsProps = {
	readonly dialog: NodeDialog | null;
	readonly onClose: () => void;
};

export default function NodeDialogs({ dialog, onClose }: NodeDialogsProps): ReactElement | null {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const folderMutations = useFolderMutations();
	const bulkActions = useBulkActions();
	const undo = useUndo();
	const goTo = useGoTo();
	const download = useFileDownload();
	const paintOptions: ApiMutationOptions<ColorInput, FolderDto> = {
		call: paintFolder,
		invalidates: [QUERY_KEYS.folders],
		failureDisplay: FAILURE_DISPLAY.toast,
		optimistic: ({ folder, color }) => updateNodes(new Set([folder.id]), colored(color)),
	};
	const paint = useApiMutation(paintOptions);

	usePreloadOnFirstInteraction(loadFilePreview);

	async function handleRename(node: NodeDto, name: NodeName): Promise<ApiResult<NodeDto>> {
		const result = await folderMutations.update(node.id, { name });

		if (result.ok) {
			onClose();
			const renamed: ToastInput = {
				tone: 'success',
				message: t(`folders.toasts.renamed.${result.data.kind}`, { name: result.data.name }),
				actions: [undo.undoRename(node)],
			};

			showToast(renamed);
		}

		return result;
	}

	async function handleMove(nodes: ReadonlyArray<NodeDto>, destinationId: string): Promise<ApiResult<unknown>> {
		const [node] = nodes;

		// Moved out of the folder on screen, they take with them the control the dialog gives the focus back to.
		keepFocusThroughRemovalOf(nodes.map((moving) => moving.id));

		// Several at once: the toast says how many moved; a single one shows its error in the dialog.
		if (nodes.length > 1 || node === undefined) {
			onClose();
			await bulkActions.moveAll(nodes, destinationId);

			return { ok: true, data: null };
		}

		const result = await folderMutations.update(node.id, { parentId: destinationId });

		if (result.ok) {
			onClose();
			const moved: ToastInput = {
				tone: 'success',
				message: t(`folders.toasts.moved.${result.data.kind}`, { name: result.data.name }),
				actions: [undo.undoMove([node]), goTo.toLocation(destinationId)],
			};

			showToast(moved);
		}

		return result;
	}

	function applyColor(folder: FolderDto, color: FolderColor | null): void {
		onClose();
		void paint.run({ folder, color });
	}

	if (dialog === null) {
		return null;
	}

	switch (dialog.type) {
		case DIALOG.rename:
			return (
				<NameDialog
					title={t(`folders.nameDialog.renameTitle.${dialog.node.kind}`)}
					submitLabel={t('folders.nameDialog.submitRename')}
					initialName={dialog.node.name}
					currentName={dialog.node.name}
					selectionEnd={renameSelectionEnd(dialog.node)}
					onSubmit={(name) => handleRename(dialog.node, name)}
					onClose={onClose}
				/>
			);
		case DIALOG.move:
			return (
				<MoveNodeDialog
					nodes={dialog.nodes}
					startAt={startOfMove(dialog.nodes)}
					onMove={(destinationId) => handleMove(dialog.nodes, destinationId)}
					onClose={onClose}
				/>
			);
		case DIALOG.share:
			return <ShareDialog file={dialog.file} onClose={onClose} />;
		case DIALOG.requestFiles:
			return <UploadLinkDialog folder={dialog.folder} onClose={onClose} />;
		case DIALOG.shareAsAlbum:
			return <FolderAlbumDialog folder={dialog.folder} onClose={onClose} />;
		case DIALOG.shareFolder:
			return <FolderLinkDialog folder={dialog.folder} onClose={onClose} />;
		case DIALOG.color:
			return <FolderColorDialog folder={dialog.folder} onApply={(color) => applyColor(dialog.folder, color)} onClose={onClose} />;
		case DIALOG.rewind:
			return <RewindDialog folder={rewindTargetOf(dialog.folder, t('folders.rootName'))} onClose={onClose} />;
		case DIALOG.collect:
			return <CollectionPickerDialog nodes={dialog.nodes} onClose={onClose} />;
		case DIALOG.versions:
			return <VersionsDialog file={dialog.file} onClose={onClose} />;
		case DIALOG.preview:
			return (
				<Suspense fallback={null}>
					<FilePreview dialog={dialog} onDownload={download} onClose={onClose} />
				</Suspense>
			);
		default:
			return assertUnreachable(dialog);
	}
}

function paintFolder({ folder, color }: ColorInput): Promise<ApiResult<FolderDto>> {
	return setFolderColor(folder.id, color);
}

// The root's own name is empty: it reads as "My files", as everywhere else.
function rewindTargetOf(folder: FolderDto, rootName: string): { readonly id: NodeId; readonly name: string } {
	return { id: folder.id, name: isRootFolder(folder) ? rootName : folder.name };
}

// Where the first item is: the items moved together come from one folder. Only the root has no
// parent, and the root is never listed, so it never reaches the move dialog.
function startOfMove(nodes: ReadonlyArray<NodeDto>): NodeId {
	const parentId = nodes[0]?.parentId ?? null;

	if (parentId === null) {
		throw new Error('The root folder cannot be moved');
	}

	return parentId;
}

function loadFilePreview(): Promise<{ readonly default: typeof FilePreviewComponent }> {
	return import('@/features/preview/filePreview/FilePreview');
}
