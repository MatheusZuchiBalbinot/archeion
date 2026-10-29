import type { FileDto, NodeDto } from '@archeion/shared';

import { useFileDownload } from '@/hooks/useFileDownload';
import { useMoveToTrash } from '@/hooks/useMoveToTrash';
import { useStarToggle } from '@/hooks/useStarToggle';

import type { NodeActions } from './nodeActions';

// The actions that need a dialog before they run.
export type NodeDialog = { type: 'rename'; node: NodeDto } | { type: 'move'; nodes: ReadonlyArray<NodeDto> } | { type: 'share'; file: FileDto };

/**
 * Every action on an item, for any page that lists items: the ones that ask first open a dialog
 * through `openDialog`, which the page renders with `NodeDialogs`.
 */
export function useNodeActions(openDialog: (dialog: NodeDialog) => void): NodeActions {
	const download = useFileDownload();
	const trash = useMoveToTrash();
	const toggleStar = useStarToggle();

	return {
		onRename: (node) => openDialog({ type: 'rename', node }),
		onMove: (node) => openDialog({ type: 'move', nodes: [node] }),
		onShare: (file) => openDialog({ type: 'share', file }),
		onDownload: download,
		onTrash: trash,
		onToggleStar: toggleStar,
	};
}
