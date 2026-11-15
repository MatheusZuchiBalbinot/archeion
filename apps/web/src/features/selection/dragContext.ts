import { createContext, useContext } from 'react';

import type { NodeDto, NodeId } from '@archeion/shared';

import type { DROP_RESULT } from '@/constants/archeion';
import type { RelativeFile } from '@/features/uploads/domain/folderUploadPlan/folderUploadPlan';
import type { UploadDestination } from '@/features/uploads/uploadsContext';

// The folder under the pointer, and what a drop there would do.
export type DragTarget = {
	readonly folderId: NodeId;
	readonly folderName: string;
	readonly verdict: (typeof DROP_RESULT)[keyof typeof DROP_RESULT];
};

export type ItemDrag = {
	// What is being dragged now; empty when nothing is.
	readonly dragged: ReadonlyArray<NodeDto>;
	// The folder the dragged items are over, or null between folders.
	readonly target: DragTarget | null;
	readonly start: (nodes: ReadonlyArray<NodeDto>) => void;
	readonly end: () => void;
	readonly point: (target: DragTarget) => void;
	// The pointer left this folder.
	readonly leave: (folderId: NodeId) => void;
	// What a drop does, made once here: every folder row is a drop target, and building these in each
	// row was a good part of a long list's first render.
	readonly moveInto: (nodes: ReadonlyArray<NodeDto>, folderId: NodeId) => Promise<void>;
	readonly uploadInto: (files: ReadonlyArray<RelativeFile<File>>, destination: UploadDestination) => void;
};

// The type the dragged items travel under, so a drop of files from the computer is never taken for them.
export const ITEM_DRAG_TYPE = 'application/x-archeion-items';

export const ItemDragContext = createContext<ItemDrag | null>(null);

/**
 * Items dragged within the drive, from a list or grid to a folder anywhere on the page (the list,
 * the grid, My files in the sidebar, the path on top). Dragging only ever moves items into a
 * folder: the lists keep their own order.
 */
export function useItemDrag(): ItemDrag {
	const drag = useContext(ItemDragContext);

	if (drag === null) {
		throw new Error('useItemDrag must be used inside ItemDragProvider');
	}

	return drag;
}
