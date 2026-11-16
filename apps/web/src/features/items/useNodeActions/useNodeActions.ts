import { useNavigate } from 'react-router';

import { ITEM_MOVE, NODE_KIND, type CollectionMoveRequest, type FileDto, type FolderDto, type NodeDto } from '@archeion/shared';

import { auditRoute } from '@/constants/archeion';

import { useCollectionItemActions, type CollectionRef } from '../data/useCollectionItemActions';
import { useFileDownload } from '../data/useFileDownload';
import { useGoTo } from '../data/useGoTo';
import type { NodeActions, OrderedCollectionActions } from '../nodeActions';
import { useCopyNode } from './useCopyNode';
import { useMoveToTrash } from './useMoveToTrash';
import { useStarToggle } from './useStarToggle';

// A preview as a page shows it: `onShow` tells the page which file is on screen, for its address.
export type PreviewDialog = {
	type: 'preview';
	files: ReadonlyArray<FileDto>;
	startIndex: number;
	// It opens straight in the editor (a text file just created).
	isEditing: boolean;
	onShow: (fileId: string) => void;
};

// The actions that need a dialog before they run.
export type NodeDialog =
	| { type: 'rename'; node: NodeDto }
	| { type: 'move'; nodes: ReadonlyArray<NodeDto> }
	| { type: 'share'; file: FileDto }
	| PreviewDialog
	| { type: 'color'; folder: FolderDto }
	| { type: 'requestFiles'; folder: FolderDto }
	| { type: 'shareAsAlbum'; folder: FolderDto }
	| { type: 'shareFolder'; folder: FolderDto }
	| { type: 'collect'; nodes: ReadonlyArray<NodeDto> }
	| { type: 'rewind'; folder: FolderDto }
	| { type: 'versions'; file: FileDto };

// What asks for a dialog: a preview is asked for without `onShow`, which the page adds.
export type NodeDialogRequest = Exclude<NodeDialog, PreviewDialog> | Omit<PreviewDialog, 'onShow'>;

export type NodeActionsInput = {
	readonly openDialog: (dialog: NodeDialogRequest) => void;
	readonly showDetails: (nodeId: string) => void;
	// The items on the page: the preview goes through their files.
	readonly items: ReadonlyArray<NodeDto>;
	// On a collection's page, the collection, whose items' menus can take them out, order them and
	// pick its cover.
	readonly collection?: CollectionRef;
	// On a folder's page, that folder: its items need no way to their own folder.
	readonly listedFolderId?: string;
	// The list goes on past `items`: its last loaded item is not the last one.
	readonly hasMoreItems?: boolean;
};

/**
 * Every action on an item, for any page that lists items: the ones that ask first open a dialog
 * through `openDialog`, which the page renders with `NodeDialogs`; details open the page's panel.
 */
export function useNodeActions({ openDialog, showDetails, items, collection, listedFolderId, hasMoreItems = false }: NodeActionsInput): NodeActions {
	const collectionActions = useCollectionItemActions(collection ?? null);
	const inCollection: OrderedCollectionActions | null = collectionActions === null ? null : { ...collectionActions, canMove };
	const download = useFileDownload();
	const trash = useMoveToTrash();
	const copy = useCopyNode();
	const toggleStar = useStarToggle();
	const goTo = useGoTo();
	const navigate = useNavigate();

	// Every file opens in the preview, the page's other files a key away; what the browser cannot
	// show offers its download there. A file the page does not list is previewed alone.
	function open(file: FileDto): void {
		const pageFiles = items.filter(isFile);
		const startIndex = pageFiles.findIndex((candidate) => candidate.id === file.id);
		const isListed = startIndex !== -1;
		const dialog: NodeDialogRequest = isListed
			? { type: 'preview', files: pageFiles, startIndex, isEditing: false }
			: { type: 'preview', files: [file], startIndex: 0, isEditing: false };

		openDialog(dialog);
	}

	return {
		onOpen: open,
		onRename: (node) => openDialog({ type: 'rename', node }),
		onMove: (node) => openDialog({ type: 'move', nodes: [node] }),
		onShare: (file) => openDialog({ type: 'share', file }),
		onRequestFiles: (folder) => openDialog({ type: 'requestFiles', folder }),
		onShareAsAlbum: (folder) => openDialog({ type: 'shareAsAlbum', folder }),
		onShareFolder: (folder) => openDialog({ type: 'shareFolder', folder }),
		onPickColor: (folder) => openDialog({ type: 'color', folder }),
		onCollect: (nodes) => openDialog({ type: 'collect', nodes }),
		onRewind: (folder) => openDialog({ type: 'rewind', folder }),
		inCollection,
		onDownload: download,
		onTrash: trash,
		onCopy: copy,
		onToggleStar: toggleStar,
		onShowDetails: (node) => showDetails(node.id),
		onShowInFolder: showInFolder,
		onShowVersions: (file) => openDialog({ type: 'versions', file }),
		onAudit: (node) => void navigate(auditRoute(node)),
		listedFolderId: listedFolderId ?? null,
	};

	// Up from anywhere but the top, down from anywhere but the bottom of the whole collection.
	function canMove(node: NodeDto, direction: CollectionMoveRequest['direction']): boolean {
		const position = items.findIndex((item) => item.id === node.id);

		if (direction === ITEM_MOVE.up) {
			return position > 0;
		}

		return hasMoreItems || position < items.length - 1;
	}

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
