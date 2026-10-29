import { fileCategoryOf, type FileDto, type FolderDto, type NodeDto } from '@archeion/shared';

import { useFileDownload } from '@/hooks/useFileDownload';
import { useMoveToTrash } from '@/hooks/useMoveToTrash';
import { useStarToggle } from '@/hooks/useStarToggle';

import type { NodeActions } from './nodeActions';

// The actions that need a dialog before they run.
export type NodeDialog =
	| { type: 'rename'; node: NodeDto }
	| { type: 'move'; nodes: ReadonlyArray<NodeDto> }
	| { type: 'share'; file: FileDto }
	| { type: 'view'; images: ReadonlyArray<FileDto>; startIndex: number }
	| { type: 'color'; folder: FolderDto };

export type NodeActionsInput = {
	readonly openDialog: (dialog: NodeDialog) => void;
	readonly showDetails: (nodeId: string) => void;
	// The items on the page: the viewer goes through their images.
	readonly items: ReadonlyArray<NodeDto>;
};

/**
 * Every action on an item, for any page that lists items: the ones that ask first open a dialog
 * through `openDialog`, which the page renders with `NodeDialogs`; details open the page's panel.
 */
export function useNodeActions({ openDialog, showDetails, items }: NodeActionsInput): NodeActions {
	const download = useFileDownload();
	const trash = useMoveToTrash();
	const toggleStar = useStarToggle();

	function open(file: FileDto): void {
		const images = items.filter(isImageFile);
		const startIndex = images.findIndex((image) => image.id === file.id);

		if (startIndex === -1) {
			download(file);

			return;
		}

		openDialog({ type: 'view', images, startIndex });
	}

	return {
		onOpen: open,
		onRename: (node) => openDialog({ type: 'rename', node }),
		onMove: (node) => openDialog({ type: 'move', nodes: [node] }),
		onShare: (file) => openDialog({ type: 'share', file }),
		onPickColor: (folder) => openDialog({ type: 'color', folder }),
		onDownload: download,
		onTrash: trash,
		onToggleStar: toggleStar,
		onShowDetails: (node) => showDetails(node.id),
	};
}

function isImageFile(node: NodeDto): node is FileDto {
	return node.kind === 'file' && fileCategoryOf(node.name) === 'image';
}
