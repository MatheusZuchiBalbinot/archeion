import type { TFunction } from 'i18next';
import { History, Inbox, Info, ListChecks, MoreHorizontal, ScrollText } from 'lucide-react';
import type { ReactElement, Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import type { FolderDto } from '@archeion/shared';

import Menu, { type MenuHandle, type MenuItem } from '@/components/ui/overlays/menu/Menu';
import { folderRoute, ICON_SIZE } from '@/constants/archeion';
import { newActionItems, useNewActions } from '@/features/items/newActionsContext';
import { menuItemsOf, type NodeActions } from '@/features/items/nodeActions';
import { useItemActions } from '@/features/items/nodeActionsContext';

type FolderMoreActionsProps = {
	readonly folder: FolderDto;
	readonly isRoot: boolean;
	// Null when there is nothing left to select: an empty folder, or all of it selected already.
	readonly onSelectAll: (() => void) | null;
	// A right click on the folder's free space opens this same menu where the pointer is.
	readonly ref?: Ref<MenuHandle>;
};

// The way up the path already shows where the folder is.
const LEFT_OUT_KEYS: ReadonlySet<string> = new Set(['showInFolder']);

/**
 * The menu of the folder open: first what goes into it (New) and selecting all of it, then the same
 * actions as its row's menu one level up, so renaming, moving or coloring it needs no going up
 * first. The root, the whole drive, only takes files, shows its details and history and goes back in
 * time.
 */
export default function FolderMoreActions({ folder, isRoot, onSelectAll, ref }: FolderMoreActionsProps): ReactElement {
	const { t } = useTranslation();
	const actions = useItemActions();
	const newActions = useNewActions();
	const navigate = useNavigate();
	const label = t('folders.moreActions');

	// The folder open leaves the page with it: its parent opens, with the toast's "Undo".
	function trashAndGoUp(): void {
		actions.onTrash(folder);

		if (folder.parentId !== null) {
			void navigate(folderRoute(folder.parentId));
		}
	}

	const openFolderActions: NodeActions = { ...actions, onTrash: trashAndGoUp };
	const folderItems = isRoot
		? rootItemsOf(folder, actions, t)
		: menuItemsOf(folder, openFolderActions, t).filter((item) => !LEFT_OUT_KEYS.has(item.key));
	const createItems = newActions === null ? [] : newActionItems(newActions, t);
	const selectAll: ReadonlyArray<MenuItem> =
		onSelectAll === null ? [] : [{ key: 'selectAll', label: t('bulk.selectAll'), icon: ListChecks, onSelect: onSelectAll }];

	return (
		<Menu
			ref={ref}
			label={label}
			tooltip={label}
			triggerClassName="button button-quiet button-icon"
			trigger={<MoreHorizontal size={ICON_SIZE.md} aria-hidden="true" />}
			placement="below-end"
			items={() => [...createItems, ...selectAll, ...folderItems]}
		/>
	);
}

function rootItemsOf(root: FolderDto, actions: NodeActions, t: TFunction): ReadonlyArray<MenuItem> {
	return [
		{ key: 'details', label: t('details.title'), icon: Info, onSelect: () => actions.onShowDetails(root) },
		{ key: 'audit', label: t('folders.audit'), icon: ScrollText, onSelect: () => actions.onAudit(root) },
		{ key: 'requestFiles', label: t('uploadLinks.action'), icon: Inbox, onSelect: () => actions.onRequestFiles(root) },
		{ key: 'rewind', label: t('rewind.action'), icon: History, onSelect: () => actions.onRewind(root) },
	];
}
