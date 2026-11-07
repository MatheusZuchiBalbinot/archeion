import { useRef, type MouseEvent, type RefObject } from 'react';

import type { MenuHandle } from '@/components/ui/overlays/menu/Menu';
import { SECONDARY_MOUSE_BUTTON } from '@/constants/archeion';

export type ItemContextMenu = {
	// Given to the item's own actions menu, the one behind its "⋯" button.
	readonly menuRef: RefObject<MenuHandle | null>;
	// Spread on the row or card: a pointer's shortcut to the menu the keyboard reaches by its button.
	readonly opener: { readonly onContextMenu: (event: MouseEvent<HTMLElement>) => void };
};

/**
 * A right click on a row or a card opens the item's actions menu where the pointer is; the
 * keyboard's context menu key (or Shift+F10) opens it beside its "⋯" button. Shift with the right
 * click leaves the browser's own menu, for "Open in new tab" on the item's name.
 */
export function useItemContextMenu(): ItemContextMenu {
	const menuRef = useRef<MenuHandle>(null);

	function handleContextMenu(event: MouseEvent<HTMLElement>): void {
		if (event.shiftKey) {
			return;
		}

		event.preventDefault();

		const isPointer = event.button === SECONDARY_MOUSE_BUTTON;

		menuRef.current?.openAt(isPointer ? { x: event.clientX, y: event.clientY } : null);
	}

	return { menuRef, opener: { onContextMenu: handleContextMenu } };
}
