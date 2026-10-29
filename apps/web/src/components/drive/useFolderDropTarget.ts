import { useState, type DragEvent } from 'react';

import { readDroppedFiles } from '@/components/uploads/readDroppedFiles';
import { useUploadEntries } from '@/components/uploads/useUploadEntries';

import { ITEM_DRAG_TYPE, useItemDrag } from './dragContext';
import { useBulkActions } from './useBulkActions';

export type FolderDropTarget = {
	readonly 'data-drop-over': '' | undefined;
	readonly onDragOver: (event: DragEvent<HTMLElement>) => void;
	readonly onDragLeave: () => void;
	readonly onDrop: (event: DragEvent<HTMLElement>) => void;
};

/**
 * Lets dragged items be dropped on a folder, which moves them there; files dragged from the
 * computer are uploaded into it. A folder never takes itself,
 * and items already in it stay where they are; the API refuses the rest of what cannot be (a
 * folder into its own subfolder), and the toast says how many moved.
 */
export function useFolderDropTarget(folderId: string, folderName: string): FolderDropTarget {
	const drag = useItemDrag();
	const bulkActions = useBulkActions();
	const uploadEntries = useUploadEntries();
	const [isOver, setIsOver] = useState(false);
	const toMove = drag.dragged.filter((node) => node.parentId !== folderId);
	const isDraggingItself = drag.dragged.some((node) => node.id === folderId);
	const canTake = toMove.length > 0 && !isDraggingItself;

	function carriesItems(event: DragEvent<HTMLElement>): boolean {
		return Array.from(event.dataTransfer.types).includes(ITEM_DRAG_TYPE);
	}

	function carriesFiles(event: DragEvent<HTMLElement>): boolean {
		return Array.from(event.dataTransfer.types).includes('Files');
	}

	// Items from the drive it can take, or files from the computer, which any folder takes.
	function accepts(event: DragEvent<HTMLElement>): boolean {
		return (carriesItems(event) && canTake) || carriesFiles(event);
	}

	function handleDragOver(event: DragEvent<HTMLElement>): void {
		if (!accepts(event)) {
			return;
		}

		// Taking the event is what tells the browser this is a place to drop.
		event.preventDefault();
		event.dataTransfer.dropEffect = carriesFiles(event) ? 'copy' : 'move';
		setIsOver(true);
	}

	function handleDrop(event: DragEvent<HTMLElement>): void {
		setIsOver(false);

		if (!accepts(event)) {
			return;
		}

		event.preventDefault();
		// The drop on a folder row must not reach the page's drop zone for files around it.
		event.stopPropagation();

		if (carriesFiles(event)) {
			void readDroppedFiles(event.dataTransfer).then((files) => uploadEntries(files, { folderId, folderName }));

			return;
		}

		drag.end();
		void bulkActions.moveAll(toMove, folderId);
	}

	return { 'data-drop-over': isOver ? '' : undefined, onDragOver: handleDragOver, onDragLeave: () => setIsOver(false), onDrop: handleDrop };
}
