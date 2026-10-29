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

const GAP_PX = 4;
const EDGE_PX = 8;

/**
 * Places a list of options under the box that opened it, or above when the window has no room
 * below, at least as wide as the box and pulled back from the window's right edge.
 */
export function listboxPlacement(anchor: Box, list: Size, viewport: Size): ListboxPlacement {
	const width = Math.max(list.width, anchor.width);
	const left = Math.max(EDGE_PX, Math.min(anchor.left, viewport.width - width - EDGE_PX));
	const position = { left: `${left}px`, minWidth: `${anchor.width}px` };
	const hasRoomBelow = anchor.bottom + GAP_PX + list.height <= viewport.height;

	if (hasRoomBelow) {
		return { ...position, top: `${anchor.bottom + GAP_PX}px`, bottom: '' };
	}

	return { ...position, top: '', bottom: `${viewport.height - anchor.top + GAP_PX}px` };
}
