import { useState, type DragEvent } from 'react';

import { ITEM_DRAG_TYPE, useItemDrag } from './dragContext';
import { useBulkActions } from './useBulkActions';

export type FolderDropTarget = {
	readonly 'data-drop-over': '' | undefined;
	readonly onDragOver: (event: DragEvent<HTMLElement>) => void;
	readonly onDragLeave: () => void;
	readonly onDrop: (event: DragEvent<HTMLElement>) => void;
};

/**
 * Lets dragged items be dropped on a folder, which moves them there. A folder never takes itself,
 * and items already in it stay where they are; the API refuses the rest of what cannot be (a
 * folder into its own subfolder), and the toast says how many moved.
 */
export function useFolderDropTarget(folderId: string): FolderDropTarget {
	const drag = useItemDrag();
	const bulkActions = useBulkActions();
	const [isOver, setIsOver] = useState(false);
	const toMove = drag.dragged.filter((node) => node.parentId !== folderId);
	const isDraggingItself = drag.dragged.some((node) => node.id === folderId);
	const canTake = toMove.length > 0 && !isDraggingItself;

	function carriesItems(event: DragEvent<HTMLElement>): boolean {
		return Array.from(event.dataTransfer.types).includes(ITEM_DRAG_TYPE);
	}

	function handleDragOver(event: DragEvent<HTMLElement>): void {
		if (!carriesItems(event) || !canTake) {
			return;
		}

		// Taking the event is what tells the browser this is a place to drop.
		event.preventDefault();
		event.dataTransfer.dropEffect = 'move';
		setIsOver(true);
	}

	function handleDrop(event: DragEvent<HTMLElement>): void {
		setIsOver(false);

		if (!carriesItems(event) || !canTake) {
			return;
		}

		event.preventDefault();
		// The drop on a folder row must not reach the page's drop zone for files around it.
		event.stopPropagation();
		drag.end();
		void bulkActions.moveAll(toMove, folderId);
	}

	return { 'data-drop-over': isOver ? '' : undefined, onDragOver: handleDragOver, onDragLeave: () => setIsOver(false), onDrop: handleDrop };
}
