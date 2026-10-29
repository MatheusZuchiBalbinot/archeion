import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { NodeDto, NodeName } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { useToast } from '@/components/toast/toastContext';
import { useFileDownload } from '@/hooks/useFileDownload';
import { useFolderMutations } from '@/hooks/useFolderMutations';
import { useUndo } from '@/hooks/useUndo';
import { assertUnreachable } from '@/lib/assertUnreachable';

import ImageViewer from './ImageViewer';
import MoveNodeDialog from './MoveNodeDialog';
import NameDialog from './NameDialog';
import ShareDialog from './ShareDialog';
import { useBulkActions } from './useBulkActions';
import type { NodeDialog } from './useNodeActions';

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

	async function handleRename(node: NodeDto, name: NodeName): Promise<ApiResult<NodeDto>> {
		const result = await folderMutations.update(node.id, { name });

		if (result.ok) {
			onClose();
			showToast({ tone: 'success', message: t(`folders.toasts.renamed.${result.data.kind}`, { name: result.data.name }) });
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
		case 'view':
			return <ImageViewer images={dialog.images} startIndex={dialog.startIndex} onDownload={download} onClose={onClose} />;
		default:
			return assertUnreachable(dialog);
	}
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
