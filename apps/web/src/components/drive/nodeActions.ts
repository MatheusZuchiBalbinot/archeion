import type { TFunction } from 'i18next';
import { Download, FolderInput, History, Inbox, Info, LibraryBig, Link2, ListX, Palette, PencilLine, Star, Trash2 } from 'lucide-react';

import type { FileDto, FolderDto, NodeDto } from '@archeion/shared';

import type { MenuItem } from '@/components/ui/Menu';

export type NodeActions = {
	readonly onRename: (node: NodeDto) => void;
	readonly onMove: (node: NodeDto) => void;
	readonly onDownload: (file: FileDto) => void;
	readonly onTrash: (node: NodeDto) => void;
	readonly onShare: (file: FileDto) => void;
	readonly onToggleStar: (node: NodeDto) => void;
	readonly onShowDetails: (node: NodeDto) => void;
	// Opening a file: an image shows in the viewer, anything else downloads.
	readonly onOpen: (file: FileDto) => void;
	readonly onPickColor: (folder: FolderDto) => void;
	// A link for someone without an account to send files into the folder.
	readonly onRequestFiles: (folder: FolderDto) => void;
	// Into one of the owner's collections, the items staying where they are.
	readonly onCollect: (nodes: ReadonlyArray<NodeDto>) => void;
	// The folder and everything below it back to a moment.
	readonly onRewind: (folder: FolderDto) => void;
	// Only on a collection's page: out of it, the item staying where it is.
	readonly onRemoveFromCollection: ((node: NodeDto) => void) | null;
};

/**
 * The actions menu of one item: what reads it first (download, share), then what changes it, and
 * the trash last, in red.
 */
export function menuItemsOf(node: NodeDto, actions: NodeActions, t: TFunction): ReadonlyArray<MenuItem> {
	const star: MenuItem = {
		key: 'star',
		label: t('favorites.menuItem'),
		icon: Star,
		isChecked: node.isStarred,
		onSelect: () => actions.onToggleStar(node),
	};
	const details: MenuItem = { key: 'details', label: t('details.title'), icon: Info, onSelect: () => actions.onShowDetails(node) };
	const collect: MenuItem = { key: 'collect', label: t('collections.addTo'), icon: LibraryBig, onSelect: () => actions.onCollect([node]) };
	const removeFromCollection = actions.onRemoveFromCollection;
	const uncollect: ReadonlyArray<MenuItem> =
		removeFromCollection === null
			? []
			: [{ key: 'uncollect', label: t('collections.removeFrom'), icon: ListX, onSelect: () => removeFromCollection(node) }];
	const changes: ReadonlyArray<MenuItem> = [
		star,
		collect,
		...uncollect,
		{ key: 'rename', label: t('folders.rename'), icon: PencilLine, onSelect: () => actions.onRename(node) },
		{ key: 'move', label: t('folders.move'), icon: FolderInput, onSelect: () => actions.onMove(node) },
		{ key: 'trash', label: t('folders.trash'), icon: Trash2, tone: 'danger', onSelect: () => actions.onTrash(node) },
	];

	if (node.kind === 'folder') {
		const color: MenuItem = { key: 'color', label: t('folderColor.action'), icon: Palette, onSelect: () => actions.onPickColor(node) };
		const requestFiles: MenuItem = { key: 'requestFiles', label: t('uploadLinks.action'), icon: Inbox, onSelect: () => actions.onRequestFiles(node) };
		const rewind: MenuItem = { key: 'rewind', label: t('rewind.action'), icon: History, onSelect: () => actions.onRewind(node) };

		return [details, requestFiles, color, ...changes.slice(0, -1), rewind, ...changes.slice(-1)];
	}

	return [
		details,
		{ key: 'download', label: t('folders.download'), icon: Download, onSelect: () => actions.onDownload(node) },
		{ key: 'share', label: t('shares.share'), icon: Link2, onSelect: () => actions.onShare(node) },
		...changes,
	];
}
