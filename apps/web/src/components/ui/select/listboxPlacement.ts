import { FLOATING_GAP_PX, VIEWPORT_EDGE_PX } from '@/constants/archeion';

export type Box = {
	readonly top: number;
	readonly bottom: number;
	readonly left: number;
	readonly width: number;
};

export type Size = {
	readonly width: number;
	readonly height: number;
};

// Where a fixed list sits: `top` when it opens below its box, `bottom` when above.
export type ListboxPlacement = {
	readonly top: string;
	readonly bottom: string;
	readonly left: string;
	readonly minWidth: string;
};

/**
 * Places a list of options under the box that opened it, or above when the window has no room
 * below, at least as wide as the box and pulled back from the window's right edge.
 */
export function listboxPlacement(anchor: Box, list: Size, viewport: Size): ListboxPlacement {
	const width = Math.max(list.width, anchor.width);
	const left = Math.max(VIEWPORT_EDGE_PX, Math.min(anchor.left, viewport.width - width - VIEWPORT_EDGE_PX));
	const position = { left: `${left}px`, minWidth: `${anchor.width}px` };
	const hasRoomBelow = anchor.bottom + FLOATING_GAP_PX + list.height <= viewport.height;

	if (hasRoomBelow) {
		return { ...position, top: `${anchor.bottom + FLOATING_GAP_PX}px`, bottom: '' };
	}

	return { ...position, top: '', bottom: `${viewport.height - anchor.top + FLOATING_GAP_PX}px` };
}

// Set on the element, not in state: it only places the list, and measuring needs it rendered.
export function placeListbox(trigger: HTMLElement | null, listbox: HTMLElement | null): void {
	if (trigger === null || listbox === null) {
		return;
	}

	const list = { width: listbox.offsetWidth, height: listbox.offsetHeight };
	const viewport = { width: window.innerWidth, height: window.innerHeight };

	Object.assign(listbox.style, listboxPlacement(trigger.getBoundingClientRect(), list, viewport));
}
