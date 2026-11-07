import { useNavigate } from 'react-router';

import { NODE_KIND, type FileDto, type FolderDto, type NodeDto } from '@archeion/shared';

import { auditRoute } from '@/constants/archeion';

import { useCollectionItemActions, type CollectionRef } from '../data/useCollectionItemActions';
import { useFileDownload } from '../data/useFileDownload';
import { useGoTo } from '../data/useGoTo';
import type { NodeActions } from '../nodeActions';
import { useMoveToTrash } from './useMoveToTrash';
import { useStarToggle } from './useStarToggle';

// The actions that need a dialog before they run.
export type NodeDialog =
	| { type: 'rename'; node: NodeDto }
	| { type: 'move'; nodes: ReadonlyArray<NodeDto> }
	| { type: 'share'; file: FileDto }
	| { type: 'preview'; files: ReadonlyArray<FileDto>; startIndex: number }
	| { type: 'color'; folder: FolderDto }
	| { type: 'requestFiles'; folder: FolderDto }
	| { type: 'shareAsAlbum'; folder: FolderDto }
	| { type: 'collect'; nodes: ReadonlyArray<NodeDto> }
	| { type: 'rewind'; folder: FolderDto }
	| { type: 'versions'; file: FileDto };

export type NodeActionsInput = {
	readonly openDialog: (dialog: NodeDialog) => void;
	readonly showDetails: (nodeId: string) => void;
	// The items on the page: the preview goes through their files.
	readonly items: ReadonlyArray<NodeDto>;
	// On a collection's page, the collection, whose items' menus can take them out, order them and
	// pick its cover.
	readonly collection?: CollectionRef;
	// On a folder's page, that folder: its items need no way to their own folder.
	readonly listedFolderId?: string;
};

/**
 * Every action on an item, for any page that lists items: the ones that ask first open a dialog
 * through `openDialog`, which the page renders with `NodeDialogs`; details open the page's panel.
 */
export function useNodeActions({ openDialog, showDetails, items, collection, listedFolderId }: NodeActionsInput): NodeActions {
	const inCollection = useCollectionItemActions(collection ?? null);
	const download = useFileDownload();
	const trash = useMoveToTrash();
	const toggleStar = useStarToggle();
	const goTo = useGoTo();
	const navigate = useNavigate();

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
		onShareAsAlbum: (folder) => openDialog({ type: 'shareAsAlbum', folder }),
		onPickColor: (folder) => openDialog({ type: 'color', folder }),
		onCollect: (nodes) => openDialog({ type: 'collect', nodes }),
		onRewind: (folder) => openDialog({ type: 'rewind', folder }),
		inCollection,
		onDownload: download,
		onTrash: trash,
		onToggleStar: toggleStar,
		onShowDetails: (node) => showDetails(node.id),
		onShowInFolder: showInFolder,
		onShowVersions: (file) => openDialog({ type: 'versions', file }),
		onAudit: (node) => void navigate(auditRoute(node)),
		listedFolderId: listedFolderId ?? null,
	};

	// The root has no folder of its own to open.
	function showInFolder(node: NodeDto): void {
		if (node.parentId === null) {
			return;
		}

		goTo.showInFolder({ id: node.id, parentId: node.parentId });
	}
}

function isFile(node: NodeDto): node is FileDto {
	return node.kind === NODE_KIND.file;
}
