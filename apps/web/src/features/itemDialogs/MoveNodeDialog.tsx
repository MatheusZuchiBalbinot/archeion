import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { NodeDto, NodeId } from '@archeion/shared';

import type { ApiResult } from '@/api/client';

import FolderPickerDialog from './folderPickerDialog/FolderPickerDialog';

type MoveNodeDialogProps = {
	// Files and folders, never the root: the root cannot move, so it has no Move button. Several
	// at once when they were selected together, all from the same folder.
	readonly nodes: ReadonlyArray<NodeDto>;
	readonly startAt: NodeId;
	readonly onMove: (destinationId: string) => Promise<ApiResult<unknown>>;
	readonly onClose: () => void;
};

/**
 * Picks where items go: the folders being moved are not offered, and their own folder cannot be
 * confirmed, since nothing would change.
 */
export default function MoveNodeDialog({ nodes, startAt, onMove, onClose }: MoveNodeDialogProps): ReactElement {
	const { t } = useTranslation();
	const [firstNode] = nodes;
	const title =
		nodes.length === 1 && firstNode !== undefined
			? t('folders.moveDialog.title', { name: firstNode.name })
			: t('folders.moveDialog.titleMany', { count: nodes.length });

	return (
		<FolderPickerDialog
			title={title}
			confirmLabel={t('folders.moveDialog.submit')}
			startAt={startAt}
			hiddenIds={new Set(nodes.map((node) => node.id))}
			isUnchanged={(folderId) => nodes.every((node) => node.parentId === folderId)}
			onPick={(folder) => onMove(folder.id)}
			onClose={onClose}
		/>
	);
}
