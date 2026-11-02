import { useRef, useState, type DragEvent } from 'react';

import type { RelativeFile } from '@/features/uploads/domain/folderUploadPlan/folderUploadPlan';
import { readDroppedFiles } from '@/features/uploads/readDroppedFiles';

export type FileDrop = {
	readonly isDragging: boolean;
	readonly onDragEnter: (event: DragEvent<HTMLElement>) => void;
	readonly onDragOver: (event: DragEvent<HTMLElement>) => void;
	readonly onDragLeave: (event: DragEvent<HTMLElement>) => void;
	readonly onDrop: (event: DragEvent<HTMLElement>) => void;
};

/**
 * Handlers that take files (and folders) dragged onto an element. Dragging is never the only way: the page
 * keeps its "Upload files" button (WCAG 2.5.7).
 */
export function useFileDrop(onFiles: (files: ReadonlyArray<RelativeFile<File>>) => void): FileDrop {
	const [isDragging, setIsDragging] = useState(false);
	// Entering a child fires dragenter on it before dragleave on the parent: a count, not a flag,
	// says when the pointer really left.
	const depthRef = useRef(0);

	function handleDragEnter(event: DragEvent<HTMLElement>): void {
		if (!carriesFiles(event)) {
			return;
		}

		event.preventDefault();
		depthRef.current += 1;
		setIsDragging(true);
	}

	function handleDragOver(event: DragEvent<HTMLElement>): void {
		if (!carriesFiles(event)) {
			return;
		}

		// Without this the browser refuses the drop and opens the file instead.
		event.preventDefault();
	}

	function handleDragLeave(event: DragEvent<HTMLElement>): void {
		if (!carriesFiles(event)) {
			return;
		}

		depthRef.current = Math.max(0, depthRef.current - 1);

		if (depthRef.current > 0) {
			return;
		}

		setIsDragging(false);
	}

	function handleDrop(event: DragEvent<HTMLElement>): void {
		if (!carriesFiles(event)) {
			return;
		}

		event.preventDefault();
		depthRef.current = 0;
		setIsDragging(false);
		// Read now, while the drop lasts; folders are walked after.
		void readDroppedFiles(event.dataTransfer).then(onFiles);
	}

	return { isDragging, onDragEnter: handleDragEnter, onDragOver: handleDragOver, onDragLeave: handleDragLeave, onDrop: handleDrop };
}

function carriesFiles(event: DragEvent<HTMLElement>): boolean {
	return Array.from(event.dataTransfer.types).includes('Files');
}
