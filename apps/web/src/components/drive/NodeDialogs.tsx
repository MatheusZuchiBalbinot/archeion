import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { NodeDto, NodeName } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { useToast } from '@/components/toast/toastContext';
import { useFolderMutations } from '@/hooks/useFolderMutations';
import { assertUnreachable } from '@/lib/assertUnreachable';

import MoveNodeDialog from './MoveNodeDialog';
import NameDialog from './NameDialog';
import ShareDialog from './ShareDialog';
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

	async function handleRename(node: NodeDto, name: NodeName): Promise<ApiResult<NodeDto>> {
		const result = await folderMutations.update(node.id, { name });

		if (result.ok) {
			onClose();
			showToast({ tone: 'success', message: t(`folders.toasts.renamed.${result.data.kind}`, { name: result.data.name }) });
		}

		return result;
	}

	async function handleMove(node: NodeDto, destinationId: string): Promise<ApiResult<NodeDto>> {
		const result = await folderMutations.update(node.id, { parentId: destinationId });

		if (result.ok) {
			onClose();
			showToast({ tone: 'success', message: t(`folders.toasts.moved.${result.data.kind}`, { name: result.data.name }) });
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
					node={dialog.node}
					startAt={startOfMove(dialog.node)}
					onMove={(destinationId) => handleMove(dialog.node, destinationId)}
					onClose={onClose}
				/>
			);
		case 'share':
			return <ShareDialog file={dialog.file} onClose={onClose} />;
		default:
			return assertUnreachable(dialog);
	}
}

// Only the root has no parent, and the root is never listed, so it never reaches the move dialog.
function startOfMove(node: NodeDto): string {
	if (node.parentId === null) {
		throw new Error('The root folder cannot be moved');
	}

	return node.parentId;
}
