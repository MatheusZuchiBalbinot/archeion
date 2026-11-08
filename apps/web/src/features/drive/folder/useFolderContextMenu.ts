import { useRef, type MouseEvent, type RefObject } from 'react';

import type { MenuHandle } from '@/components/ui/overlays/menu/Menu';

export type FolderContextMenu = {
	// Given to the open folder's own menu, the one behind its "⋯" button.
	readonly menuRef: RefObject<MenuHandle | null>;
	readonly onContextMenu: (event: MouseEvent<HTMLElement>) => void;
};

// Where the browser's own menu stays: a field, to paste; a link, to open it in a new tab.
const OWN_MENU_TARGETS = 'input, textarea, select, a[href], [contenteditable="true"]';

/**
 * A right click on the folder's free space, outside any item, opens the folder's menu where the
 * pointer is: New, select all, details, its history. An item's own right click comes first and
 * keeps its menu; Shift leaves the browser's.
 */
export function useFolderContextMenu(): FolderContextMenu {
	const menuRef = useRef<MenuHandle>(null);

	function onContextMenu(event: MouseEvent<HTMLElement>): void {
		const isOwnMenuTarget = event.target instanceof Element && event.target.closest(OWN_MENU_TARGETS) !== null;
		const isTakenElsewhere = event.defaultPrevented || event.shiftKey || isOwnMenuTarget;

		if (isTakenElsewhere) {
			return;
		}

		event.preventDefault();
		menuRef.current?.openAt({ x: event.clientX, y: event.clientY });
	}

	return { menuRef, onContextMenu };
}
