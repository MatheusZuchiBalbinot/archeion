import type { TFunction } from 'i18next';
import {
	ArrowDown,
	ArrowUp,
	Copy,
	Download,
	FolderInput,
	FolderOpen,
	History,
	Image,
	ImageOff,
	Images,
	Inbox,
	Info,
	Layers,
	LibraryBig,
	Link2,
	ListX,
	Palette,
	PencilLine,
	ScrollText,
	Star,
	Trash2,
} from 'lucide-react';

import {
	FILE_CATEGORY,
	fileCategoryOf,
	ITEM_MOVE,
	NODE_KIND,
	type CollectionMoveRequest,
	type FileDto,
	type FolderDto,
	type NodeDto,
} from '@archeion/shared';

import type { MenuItem } from '@/components/ui/overlays/menu/Menu';

import type { CollectionItemActions } from './data/useCollectionItemActions';
import { keepFocusThroughRemoval } from './focusAfterRemoval';

// A collection's item actions with where the item stands: the first goes no higher, the last no lower.
export type OrderedCollectionActions = CollectionItemActions & {
	readonly canMove: (node: NodeDto, direction: CollectionMoveRequest['direction']) => boolean;
};

export type NodeActions = {
	readonly onRename: (node: NodeDto) => void;
	readonly onMove: (node: NodeDto) => void;
	readonly onDownload: (file: FileDto) => void;
	readonly onTrash: (node: NodeDto) => void;
	// A copy beside it, as "name (2)"; a folder's with everything under it.
	readonly onCopy: (node: NodeDto) => void;
	readonly onShare: (file: FileDto) => void;
	readonly onToggleStar: (node: NodeDto) => void;
	readonly onShowDetails: (node: NodeDto) => void;
	// Opening a file: an image shows in the viewer, anything else downloads.
	readonly onOpen: (file: FileDto) => void;
	readonly onPickColor: (folder: FolderDto) => void;
	// A link for someone without an account to send files into the folder.
	readonly onRequestFiles: (folder: FolderDto) => void;
	// Its files, as they are now, in a public album.
	readonly onShareAsAlbum: (folder: FolderDto) => void;
	readonly onShareFolder: (folder: FolderDto) => void;
	// Into one of the owner's collections, the items staying where they are.
	readonly onCollect: (nodes: ReadonlyArray<NodeDto>) => void;
	// The folder and everything below it back to a moment.
	readonly onRewind: (folder: FolderDto) => void;
	// Only on a collection's page: out of it, up or down in its order, as its cover.
	readonly inCollection: OrderedCollectionActions | null;
	// The folder the item is in, opened with the item pointed out.
	readonly onShowInFolder: (node: NodeDto) => void;
	// A file's earlier contents, in a dialog of their own.
	readonly onShowVersions: (file: FileDto) => void;
	// What happened to the item: a folder's with everything under it, on the activity page.
	readonly onAudit: (node: NodeDto) => void;
	// The folder the page lists, whose items are already where they live; null on any other page.
	readonly listedFolderId: string | null;
};

/** What reads the item first (download, share), then what changes it, and the trash last, in red. */
export function menuItemsOf(node: NodeDto, actions: NodeActions, t: TFunction): ReadonlyArray<MenuItem> {
	const star: MenuItem = {
		key: 'star',
		label: t('favorites.menuItem'),
		icon: Star,
		isChecked: node.isStarred,
		onSelect: () => actions.onToggleStar(node),
	};
	const details: MenuItem = {
		key: 'details',
		label: t('details.title'),
		icon: Info,
		onSelect: () => actions.onShowDetails(node),
	};
	const isElsewhere = node.parentId !== null && node.parentId !== actions.listedFolderId;
	const showInFolder: MenuItem = {
		key: 'showInFolder',
		label: t('folders.showInFolder'),
		icon: FolderOpen,
		onSelect: () => actions.onShowInFolder(node),
	};
	const audit: MenuItem = {
		key: 'audit',
		label: t('folders.audit'),
		icon: ScrollText,
		onSelect: () => actions.onAudit(node),
	};
	const reads = isElsewhere ? [details, showInFolder, audit] : [details, audit];
	const collect: MenuItem = {
		key: 'collect',
		label: t('collections.addTo'),
		icon: LibraryBig,
		onSelect: () => actions.onCollect([node]),
	};
	const uncollect = actions.inCollection === null ? [] : collectionItemsOf(node, actions.inCollection, t);
	const changes: ReadonlyArray<MenuItem> = [
		star,
		collect,
		...uncollect,
		{ key: 'rename', label: t('folders.rename'), icon: PencilLine, onSelect: () => actions.onRename(node) },
		{ key: 'move', label: t('folders.move'), icon: FolderInput, onSelect: () => actions.onMove(node) },
		{ key: 'copy', label: t('copies.action'), icon: Copy, onSelect: () => actions.onCopy(node) },
		{
			key: 'trash',
			label: t('folders.trash'),
			icon: Trash2,
			tone: 'danger',
			onSelect: () => leaving(() => actions.onTrash(node)),
		},
	];

	if (node.kind === NODE_KIND.folder) {
		const color: MenuItem = {
			key: 'color',
			label: t('folderColor.action'),
			icon: Palette,
			onSelect: () => actions.onPickColor(node),
		};
		const requestFiles: MenuItem = {
			key: 'requestFiles',
			label: t('uploadLinks.action'),
			icon: Inbox,
			onSelect: () => actions.onRequestFiles(node),
		};
		const shareFolder: MenuItem = {
			key: 'shareFolder',
			label: t('folderLinks.share'),
			icon: Link2,
			onSelect: () => actions.onShareFolder(node),
		};
		const album: MenuItem = {
			key: 'shareAsAlbum',
			label: t('albums.share'),
			icon: Images,
			onSelect: () => actions.onShareAsAlbum(node),
		};
		const rewind: MenuItem = {
			key: 'rewind',
			label: t('rewind.action'),
			icon: History,
			onSelect: () => actions.onRewind(node),
		};

		return [...reads, shareFolder, requestFiles, album, color, ...changes.slice(0, -1), rewind, ...changes.slice(-1)];
	}

	return [
		...reads,
		{ key: 'download', label: t('folders.download'), icon: Download, onSelect: () => actions.onDownload(node) },
		{ key: 'share', label: t('shares.share'), icon: Link2, onSelect: () => actions.onShare(node) },
		{ key: 'versions', label: t('folders.versions'), icon: Layers, onSelect: () => actions.onShowVersions(node) },
		...changes,
	];
}

// On a collection's page: the keyboard's way to order it (no dragging needed), the cover for an
// image, and taking it out.
function collectionItemsOf(
	node: NodeDto,
	inCollection: OrderedCollectionActions,
	t: TFunction,
): ReadonlyArray<MenuItem> {
	const isImage = node.kind === NODE_KIND.file && fileCategoryOf(node.name) === FILE_CATEGORY.image;
	const isCover = inCollection.coverId === node.id;
	const moveUp: MenuItem = {
		key: 'moveUp',
		label: t('collections.moveUp'),
		icon: ArrowUp,
		onSelect: () => inCollection.move(node, ITEM_MOVE.up),
	};
	const moveDown: MenuItem = {
		key: 'moveDown',
		label: t('collections.moveDown'),
		icon: ArrowDown,
		onSelect: () => inCollection.move(node, ITEM_MOVE.down),
	};
	const order = [
		...(inCollection.canMove(node, ITEM_MOVE.up) ? [moveUp] : []),
		...(inCollection.canMove(node, ITEM_MOVE.down) ? [moveDown] : []),
	];
	const coverItem: MenuItem = isCover
		? { key: 'cover', label: t('collections.clearCover'), icon: ImageOff, onSelect: () => inCollection.setCover(null) }
		: { key: 'cover', label: t('collections.setCover'), icon: Image, onSelect: () => inCollection.setCover(node) };
	const cover = isImage ? [coverItem] : [];
	const remove: MenuItem = {
		key: 'uncollect',
		label: t('collections.removeFrom'),
		icon: ListX,
		onSelect: () => leaving(() => inCollection.remove(node)),
	};

	return [...order, ...cover, remove];
}

// An action that takes the item out of the list, and its menu's trigger with it: the focus stays in the list.
function leaving(action: () => void): void {
	keepFocusThroughRemoval();
	action();
}
