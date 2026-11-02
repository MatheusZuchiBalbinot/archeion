import { ChevronRight, Folder, FolderClosed } from 'lucide-react';
import { useEffect, useId, useRef, useState, type CSSProperties, type DragEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useMatch } from 'react-router';

import type { FolderDto, NodeDto } from '@archeion/shared';

import { useFolderDropTarget } from '@/components/drag/useFolderDropTarget/useFolderDropTarget';
import { useItemDragSource } from '@/components/drag/useItemDragSource/useItemDragSource';
import { useFolderChildren } from '@/components/nodes/useFolderChildren/useFolderChildren';
import { useFolderPath } from '@/components/nodes/useFolderPath/useFolderPath';
import BusyButton from '@/components/ui/BusyButton/BusyButton';
import IconButton from '@/components/ui/IconButton/IconButton';
import { folderRoute, ROUTES } from '@/constants/routes';
import { NO_FILTER } from '@/domain/folders/childrenFilter';
import { DEFAULT_ORDER } from '@/domain/folders/childrenOrder';
import { shelfOf, TREE_FOLDERS_SHOWN } from '@/domain/layout/navSections';

import { useOpenOnDragHover } from './useOpenOnDragHover';

type TreeState = {
	readonly currentId: string | null;
	// The folder on screen and those above it: never left behind "Show more".
	readonly pathIds: ReadonlySet<string>;
	readonly isExpanded: (folderId: string) => boolean;
	readonly toggle: (folderId: string) => void;
	readonly expand: (folderId: string) => void;
};

type FolderTreeProps = {
	readonly rootFolderId: string;
};

type SubfoldersProps = {
	readonly parentId: string;
	// From the root down to the parent: the folders above each of its subfolders.
	readonly ancestorIds: ReadonlyArray<string>;
	readonly listId: string;
	readonly depth: number;
	readonly tree: TreeState;
};

type TreeItemProps = {
	readonly folder: FolderDto;
	readonly ancestorIds: ReadonlyArray<string>;
	readonly depth: number;
	readonly tree: TreeState;
};

const ICON_SIZE = 16;
const FOLDER_ICON_SIZE = 14;

/**
 * "My files" with its folders under it, as the known drives show them: each folder opens in place
 * with its arrow, and the folders above the one on screen open on their own. Links and
 * disclosure buttons, not an ARIA tree: Tab walks them and screen readers read them as they are.
 */
export default function FolderTree({ rootFolderId }: FolderTreeProps): ReactElement {
	const { t } = useTranslation();
	const listId = useId();
	const folderMatch = useMatch(ROUTES.folder);
	const isAtRoot = useMatch(ROUTES.home) !== null;
	const currentId = folderMatch?.params.folderId ?? null;
	const currentPath = useFolderPath(currentId ?? rootFolderId);
	// Every folder above the one on screen; the root among them as soon as a folder is open.
	const ancestorIds = new Set<string>(
		currentPath.status === 'ready' && currentId !== null ? currentPath.items.slice(0, -1).map((folder) => folder.id) : [],
	);
	// What the person opened or closed by hand wins over what opens on its own.
	const [manual, setManual] = useState<ReadonlyMap<string, boolean>>(new Map());

	function isExpanded(folderId: string): boolean {
		return manual.get(folderId) ?? ancestorIds.has(folderId);
	}

	function toggle(folderId: string): void {
		setManual(new Map(manual).set(folderId, !isExpanded(folderId)));
	}

	function expand(folderId: string): void {
		if (isExpanded(folderId)) {
			return;
		}

		setManual(new Map(manual).set(folderId, true));
	}

	const pathIds = new Set(currentId === null ? ancestorIds : [...ancestorIds, currentId]);
	const tree: TreeState = { currentId, pathIds, isExpanded, toggle, expand };
	const rootDropTarget = useFolderDropTarget({ id: rootFolderId, name: t('folders.rootName'), ancestorIds: [] });

	return (
		<li className="tree-root">
			<div className="tree-row">
				<Link to={ROUTES.home} aria-current={isAtRoot ? 'page' : undefined} {...rootDropTarget}>
					<FolderClosed size={ICON_SIZE} aria-hidden="true" />
					<span className="tree-name">{t('folders.rootName')}</span>
				</Link>
				<IconButton
					label={t('folderTree.toggle', { name: t('folders.rootName') })}
					icon={ChevronRight}
					expandedControls={{ isExpanded: isExpanded(rootFolderId), controls: listId }}
					onClick={() => toggle(rootFolderId)}
				/>
			</div>
			<Subfolders parentId={rootFolderId} ancestorIds={[rootFolderId]} listId={listId} depth={1} tree={tree} />
		</li>
	);
}

// The list is always there, hidden while closed, so the arrow's aria-controls points at something;
// its folders are only asked for once it opens.
function Subfolders({ parentId, ancestorIds, listId, depth, tree }: SubfoldersProps): ReactElement {
	const isOpen = tree.isExpanded(parentId);

	return (
		<ul id={listId} className="folder-tree" hidden={!isOpen}>
			{isOpen && <SubfolderItems parentId={parentId} ancestorIds={ancestorIds} depth={depth} tree={tree} />}
		</ul>
	);
}

function SubfolderItems({ parentId, ancestorIds, depth, tree }: Omit<SubfoldersProps, 'listId'>): ReactElement | null {
	const { t } = useTranslation();
	const children = useFolderChildren(parentId, DEFAULT_ORDER, NO_FILTER);
	// A folder with many subfolders shows a few, so it does not push the rest of the sidebar away.
	const [isShowingAll, setIsShowingAll] = useState(false);

	if (children.status !== 'ready') {
		return null;
	}

	const folders = children.nodes.filter(isFolder);
	const shown = shelfOf({ entries: folders, limit: TREE_FOLDERS_SHOWN, keptIds: tree.pathIds, isShowingAll });
	const isHidingSome = shown.length < folders.length;
	const { loadMore } = children;

	function showMore(): void {
		if (isHidingSome) {
			setIsShowingAll(true);

			return;
		}

		loadMore();
	}

	return (
		<>
			{shown.map((folder) => (
				<TreeItem key={folder.id} folder={folder} ancestorIds={ancestorIds} depth={depth} tree={tree} />
			))}
			{/* Pages list folders first: while there is another page, it may hold more folders. */}
			{(isHidingSome || children.hasMore) && (
				<li style={indentOf(depth)}>
					<BusyButton className="tree-more" isBusy={children.isLoadingMore} onClick={showMore}>
						{t('folderTree.more')}
					</BusyButton>
				</li>
			)}
		</>
	);
}

// A folder of the tree: a link to it, a place to drop items, and itself something to drag elsewhere
// (into any folder but its own subfolders). Its arrow opens it in place.
function TreeItem({ folder, ancestorIds, depth, tree }: TreeItemProps): ReactElement {
	const { t } = useTranslation();
	const listId = useId();
	const isExpanded = tree.isExpanded(folder.id);
	const isCurrent = tree.currentId === folder.id;
	const linkRef = useRef<HTMLAnchorElement>(null);
	const dragSource = useItemDragSource(folder, null);
	const dropTarget = useFolderDropTarget({ id: folder.id, name: folder.name, ancestorIds });
	const openOnDragHover = useOpenOnDragHover(isExpanded, () => tree.expand(folder.id));

	function handleDragLeave(): void {
		openOnDragHover.cancel();
		dropTarget.onDragLeave();
	}

	// The folder on screen stays in sight in a long tree, as soon as its row is drawn.
	useEffect(() => {
		if (!isCurrent) {
			return;
		}

		linkRef.current?.scrollIntoView({ block: 'nearest' });
	}, [isCurrent]);

	// A drop the folder took (it prevented the default) opens it, to show where things went.
	function handleDrop(event: DragEvent<HTMLElement>): void {
		openOnDragHover.cancel();
		dropTarget.onDrop(event);

		if (!event.defaultPrevented) {
			return;
		}

		tree.expand(folder.id);
	}

	return (
		<li style={indentOf(depth)}>
			<div className="tree-row">
				<Link
					ref={linkRef}
					to={folderRoute(folder.id)}
					aria-current={isCurrent ? 'page' : undefined}
					{...dragSource}
					{...dropTarget}
					onDragEnter={openOnDragHover.onDragEnter}
					onDragLeave={handleDragLeave}
					onDrop={handleDrop}
				>
					<Folder size={FOLDER_ICON_SIZE} aria-hidden="true" />
					<span className="tree-name">{folder.name}</span>
				</Link>
				<IconButton
					label={t('folderTree.toggle', { name: folder.name })}
					icon={ChevronRight}
					expandedControls={{ isExpanded, controls: listId }}
					onClick={() => tree.toggle(folder.id)}
				/>
			</div>
			<Subfolders parentId={folder.id} ancestorIds={[...ancestorIds, folder.id]} listId={listId} depth={depth + 1} tree={tree} />
		</li>
	);
}

function isFolder(node: NodeDto): node is FolderDto {
	return node.kind === 'folder';
}

// Each level steps in by the width of its arrow, through a CSS variable the rows read.
function indentOf(depth: number): CSSProperties & Record<'--depth', number> {
	return { '--depth': depth };
}
