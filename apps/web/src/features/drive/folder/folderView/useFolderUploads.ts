import { useRef, type ChangeEvent, type RefObject } from 'react';

import type { NodeId } from '@archeion/shared';

import { useUploads } from '@/features/uploads/uploadsContext';
import { useUploadEntries } from '@/features/uploads/useUploadEntries';

import { useFileDrop, type FileDrop } from './useFileDrop';
import { useFilePaste } from './useFilePaste';

export type FolderUploads = {
	// Files dropped on the list, folders included.
	readonly fileDrop: FileDrop;
	// Opens the file picker; still inside the click, so the browser lets it open.
	readonly pickFiles: () => void;
	// The hidden input behind `pickFiles`, and what it does with the files picked.
	readonly pickerRef: RefObject<HTMLInputElement | null>;
	readonly onPicked: (event: ChangeEvent<HTMLInputElement>) => void;
};

/**
 * The ways files reach the folder on screen from its own page: dropped on the list, pasted outside a
 * field, or picked from its empty state.
 */
export function useFolderUploads(folderId: NodeId, folderName: string): FolderUploads {
	const uploadEntries = useUploadEntries();
	const { enqueue } = useUploads();
	const pickerRef = useRef<HTMLInputElement>(null);
	const destination = { folderId, folderName };
	const fileDrop = useFileDrop((files) => uploadEntries(files, destination));

	useFilePaste(destination);

	function handlePicked(event: ChangeEvent<HTMLInputElement>): void {
		enqueue(Array.from(event.target.files ?? []), destination);
		// Cleared so that choosing the same file again still fires a change.
		event.target.value = '';
	}

	return { fileDrop, pickFiles: () => pickerRef.current?.click(), pickerRef, onPicked: handlePicked };
}
