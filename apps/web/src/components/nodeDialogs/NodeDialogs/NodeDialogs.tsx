import { useQueryClient } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FolderColor, FolderDto, NodeDto, NodeName } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { describeApiError } from '@/api/describeApiError';
import { setFolderColor } from '@/api/foldersApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import ShareDialog from '@/components/links/ShareDialog/ShareDialog';
import UploadLinkDialog from '@/components/links/UploadLinkDialog/UploadLinkDialog';
import { useFileDownload } from '@/components/nodes/useFileDownload/useFileDownload';
import { useFolderMutations } from '@/components/nodes/useFolderMutations/useFolderMutations';
import type { NodeDialog } from '@/components/nodes/useNodeActions/useNodeActions';
import { useUndo } from '@/components/nodes/useUndo/useUndo';
import FilePreview from '@/components/preview/FilePreview/FilePreview';
import { useBulkActions } from '@/components/selection/useBulkActions/useBulkActions';
import { useToast } from '@/components/toast/toastContext/toastContext';
import { isRootFolder } from '@/domain/folders/folders';
import { assertUnreachable } from '@/lib/assertUnreachable';

import CollectionPickerDialog from '../CollectionPickerDialog/CollectionPickerDialog';
import FolderColorDialog from '../FolderColorDialog/FolderColorDialog';
import MoveNodeDialog from '../MoveNodeDialog/MoveNodeDialog';
import NameDialog from '../NameDialog/NameDialog';
import RewindDialog from '../RewindDialog/RewindDialog';

type NodeDialogsProps = {
	readonly dialog: NodeDialog | null;
	readonly onClose: () => void;
};

/**
 * The dialog an item action opened, if any, with what happens when it is confirmed.
 */
export default function NodeDialogs({ dialog, onClose }: NodeDialogsProps): ReactElement | null {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const folderMutations = useFolderMutations();
	const bulkActions = useBulkActions();
	const undo = useUndo();
	const download = useFileDownload();
	const queryClient = useQueryClient();

	async function handleRename(node: NodeDto, name: NodeName): Promise<ApiResult<NodeDto>> {
		const result = await folderMutations.update(node.id, { name });

		if (result.ok) {
			onClose();
			showToast({
				tone: 'success',
				message: t(`folders.toasts.renamed.${result.data.kind}`, { name: result.data.name }),
				action: undo.undoRename(node),
			});
		}

		return result;
	}

	async function handleMove(nodes: ReadonlyArray<NodeDto>, destinationId: string): Promise<ApiResult<unknown>> {
		const [node] = nodes;

		// Several at once: the toast says how many moved; a single one shows its error in the dialog.
		if (nodes.length > 1 || node === undefined) {
			onClose();
			await bulkActions.moveAll(nodes, destinationId);

			return { ok: true, data: null };
		}

		const result = await folderMutations.update(node.id, { parentId: destinationId });

		if (result.ok) {
			onClose();
			showToast({
				tone: 'success',
				message: t(`folders.toasts.moved.${result.data.kind}`, { name: result.data.name }),
				action: undo.undoMove([node]),
			});
		}

		return result;
	}

	async function applyColor(folder: FolderDto, color: FolderColor | null): Promise<void> {
		onClose();

		const result = await setFolderColor(folder.id, color);

		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });

			return;
		}

		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });
	}

	if (dialog === null) {
		return null;
	}

	switch (dialog.type) {
		case 'rename':
			return (
				<NameDialog
					title={t(`folders.nameDialog.renameTitle.${dialog.node.kind}`)}
					submitLabel={t('folders.nameDialog.submitRename')}
					initialName={dialog.node.name}
					onSubmit={(name) => handleRename(dialog.node, name)}
					onClose={onClose}
				/>
			);
		case 'move':
			return (
				<MoveNodeDialog
					nodes={dialog.nodes}
					startAt={startOfMove(dialog.nodes)}
					onMove={(destinationId) => handleMove(dialog.nodes, destinationId)}
					onClose={onClose}
				/>
			);
		case 'share':
			return <ShareDialog file={dialog.file} onClose={onClose} />;
		case 'requestFiles':
			return <UploadLinkDialog folder={dialog.folder} onClose={onClose} />;
		case 'color':
			return <FolderColorDialog folder={dialog.folder} onApply={(color) => void applyColor(dialog.folder, color)} onClose={onClose} />;
		case 'rewind':
			return <RewindDialog folder={rewindTargetOf(dialog.folder, t('folders.rootName'))} onClose={onClose} />;
		case 'collect':
			return <CollectionPickerDialog nodes={dialog.nodes} onClose={onClose} />;
		case 'preview':
			return <FilePreview files={dialog.files} startIndex={dialog.startIndex} onDownload={download} onClose={onClose} />;
		default:
			return assertUnreachable(dialog);
	}
}

// The root's own name is empty: it reads as "My files", as everywhere else.
function rewindTargetOf(folder: FolderDto, rootName: string): { readonly id: string; readonly name: string } {
	return { id: folder.id, name: isRootFolder(folder) ? rootName : folder.name };
}

// Where the first item is: the items moved together come from one folder. Only the root has no
// parent, and the root is never listed, so it never reaches the move dialog.
function startOfMove(nodes: ReadonlyArray<NodeDto>): string {
	const parentId = nodes[0]?.parentId ?? null;

	if (parentId === null) {
		throw new Error('The root folder cannot be moved');
	}

	return parentId;
}
