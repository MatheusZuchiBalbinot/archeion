import { useState, type DragEvent } from 'react';

import { DROP_HOVER, DROP_RESULT } from '@/constants/archeion';
import { readDroppedFiles } from '@/features/uploads/readDroppedFiles';
import { useUploadEntries } from '@/features/uploads/useUploadEntries';

import { dropInto, type DropFolder } from './domain/folderDrop/folderDrop';
import { ITEM_DRAG_TYPE, useItemDrag } from './dragContext';
import { useBulkActions } from './useBulkActions';

export type FolderDropTarget = {
	// Always there: while items are dragged, what does not take them fades.
	readonly 'data-drop-target': '';
	// Under the pointer and able to take what is dragged.
	readonly 'data-drop-over': '' | undefined;
	// Under the pointer, but the drop would put a folder inside itself.
	readonly 'data-drop-refused': '' | undefined;
	readonly onDragOver: (event: DragEvent<HTMLElement>) => void;
	readonly onDragLeave: () => void;
	readonly onDrop: (event: DragEvent<HTMLElement>) => void;
};

type Hover = 'none' | 'over' | 'refused';

/**
 * Lets dragged items be dropped on a folder, which moves them there; files dragged from the
 * computer are uploaded into it. A drop that would put a folder inside itself or its own
 * subfolder is refused before it happens (`dropInto`), and shown as such under the pointer.
 */
export function useFolderDropTarget(target: DropFolder): FolderDropTarget {
	const drag = useItemDrag();
	const bulkActions = useBulkActions();
	const uploadEntries = useUploadEntries();
	const [hover, setHover] = useState<Hover>('none');
	const verdict = dropInto(drag.dragged, target);

	function carriesItems(event: DragEvent<HTMLElement>): boolean {
		return Array.from(event.dataTransfer.types).includes(ITEM_DRAG_TYPE);
	}

	function carriesFiles(event: DragEvent<HTMLElement>): boolean {
		return Array.from(event.dataTransfer.types).includes('Files');
	}

	// Items from the drive it can take, or files from the computer, which any folder takes.
	function accepts(event: DragEvent<HTMLElement>): boolean {
		return (carriesItems(event) && verdict.kind === DROP_RESULT.accepted) || carriesFiles(event);
	}

	function handleDragOver(event: DragEvent<HTMLElement>): void {
		if (carriesItems(event)) {
			drag.point({ folderId: target.id, folderName: target.name, verdict: verdict.kind });
		}

		if (!accepts(event)) {
			// Not taking the event leaves the browser's "no drop" cursor; the outline and the status say why.
			setHover(carriesItems(event) && verdict.kind === DROP_RESULT.refused ? 'refused' : 'none');

			return;
		}

		// Taking the event is what tells the browser this is a place to drop.
		event.preventDefault();
		event.dataTransfer.dropEffect = carriesFiles(event) ? 'copy' : 'move';
		setHover('over');
	}

	function handleDrop(event: DragEvent<HTMLElement>): void {
		setHover('none');

		if (!accepts(event)) {
			return;
		}

		event.preventDefault();
		// The drop on a folder row must not reach the page's drop zone for files around it.
		event.stopPropagation();

		if (carriesFiles(event)) {
			void readDroppedFiles(event.dataTransfer).then((files) => uploadEntries(files, { folderId: target.id, folderName: target.name }));

			return;
		}

		if (verdict.kind !== DROP_RESULT.accepted) {
			return;
		}

		drag.end();
		void bulkActions.moveAll(verdict.nodes, target.id);
	}

	function handleDragLeave(): void {
		setHover('none');
		drag.leave(target.id);
	}

	return {
		'data-drop-target': '',
		'data-drop-over': hover === DROP_HOVER.over ? '' : undefined,
		'data-drop-refused': hover === DROP_HOVER.refused ? '' : undefined,
		onDragOver: handleDragOver,
		onDragLeave: handleDragLeave,
		onDrop: handleDrop,
	};
}
