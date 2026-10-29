import { createContext, useContext } from 'react';

import type { NodeDto } from '@archeion/shared';

export type ItemDrag = {
	// What is being dragged now; empty when nothing is.
	readonly dragged: ReadonlyArray<NodeDto>;
	readonly start: (nodes: ReadonlyArray<NodeDto>) => void;
	readonly end: () => void;
};

// The type the dragged items travel under, so a drop of files from the computer is never taken for them.
export const ITEM_DRAG_TYPE = 'application/x-archeion-items';

export const ItemDragContext = createContext<ItemDrag | null>(null);

/**
 * Items dragged within the drive, from a list or grid to a folder anywhere on the page (the list,
 * the grid, the tree in the sidebar, the path on top).
 */
export function useItemDrag(): ItemDrag {
	const drag = useContext(ItemDragContext);

	if (drag === null) {
		throw new Error('useItemDrag must be used inside ItemDragProvider');
	}

	return drag;
}
