import type { FileDto, FolderDto, NodeDto } from '@archeion/shared';

import { useFileDownload } from '@/hooks/useFileDownload';
import { useMoveToTrash } from '@/hooks/useMoveToTrash';
import { useRemoveFromCollection } from '@/hooks/useRemoveFromCollection';
import { useStarToggle } from '@/hooks/useStarToggle';

import type { NodeActions } from './nodeActions';

// The actions that need a dialog before they run.
export type NodeDialog =
	| { type: 'rename'; node: NodeDto }
	| { type: 'move'; nodes: ReadonlyArray<NodeDto> }
	| { type: 'share'; file: FileDto }
	| { type: 'preview'; files: ReadonlyArray<FileDto>; startIndex: number }
	| { type: 'color'; folder: FolderDto }
	| { type: 'requestFiles'; folder: FolderDto }
	| { type: 'collect'; nodes: ReadonlyArray<NodeDto> }
	| { type: 'rewind'; folder: FolderDto };

export type NodeActionsInput = {
	readonly openDialog: (dialog: NodeDialog) => void;
	readonly showDetails: (nodeId: string) => void;
	// The items on the page: the preview goes through their files.
	readonly items: ReadonlyArray<NodeDto>;
	// On a collection's page, the collection, which its items' menus can take them out of.
	readonly collection?: { readonly id: string; readonly name: string };
};

/**
 * Every action on an item, for any page that lists items: the ones that ask first open a dialog
 * through `openDialog`, which the page renders with `NodeDialogs`; details open the page's panel.
 */
export function useNodeActions({ openDialog, showDetails, items, collection }: NodeActionsInput): NodeActions {
	const removeFromCollection = useRemoveFromCollection(collection ?? null);
	const download = useFileDownload();
	const trash = useMoveToTrash();
	const toggleStar = useStarToggle();

	// Every file opens in the preview, the page's other files a key away; what the browser cannot
	// show offers its download there. A file the page does not list is previewed alone.
	function open(file: FileDto): void {
		const pageFiles = items.filter(isFile);
		const startIndex = pageFiles.findIndex((candidate) => candidate.id === file.id);
		const isListed = startIndex !== -1;
		const dialog: NodeDialog = isListed ? { type: 'preview', files: pageFiles, startIndex } : { type: 'preview', files: [file], startIndex: 0 };

		openDialog(dialog);
	}

	return {
		onOpen: open,
		onRename: (node) => openDialog({ type: 'rename', node }),
		onMove: (node) => openDialog({ type: 'move', nodes: [node] }),
		onShare: (file) => openDialog({ type: 'share', file }),
		onRequestFiles: (folder) => openDialog({ type: 'requestFiles', folder }),
		onPickColor: (folder) => openDialog({ type: 'color', folder }),
		onCollect: (nodes) => openDialog({ type: 'collect', nodes }),
		onRewind: (folder) => openDialog({ type: 'rewind', folder }),
		onRemoveFromCollection: removeFromCollection,
		onDownload: download,
		onTrash: trash,
		onToggleStar: toggleStar,
		onShowDetails: (node) => showDetails(node.id),
	};
}

function isFile(node: NodeDto): node is FileDto {
	return node.kind === 'file';
}
