import { useState } from 'react';

import type { FileDto, NodeId, PreviewKind } from '@archeion/shared';

import type { PreviewDialog } from '@/features/items/useNodeActions/useNodeActions';

import { nextImageIndexOf, previewKindOf } from '../domain/previewKind/previewKind';
import { TEXT_PREVIEW_MAX_BYTES } from '../useFileContent';

export type PreviewedFile = {
	readonly index: number;
	// The page's entry; the file shown may be a newer save of it.
	readonly listedId: NodeId | null;
	readonly file: FileDto | null;
	readonly kind: PreviewKind | 'none';
	readonly isEditable: boolean;
	readonly nextImageIndex: number | null;
	// What takes the place of the file shown when it leaves: the next one, or the one before at the end.
	readonly neighbour: FileDto | null;
	readonly show: (target: FileDto) => void;
	readonly keepSaved: (saved: FileDto) => void;
};

const EDITABLE_KINDS: ReadonlySet<PreviewKind | 'none'> = new Set(['text', 'markdown', 'csv']);

export function usePreviewedFile({ files, startIndex, onShow }: PreviewDialog): PreviewedFile {
	// By id, not position: a file leaving the list (to the trash) does not shift what is on screen.
	const [currentId, setCurrentId] = useState(files[startIndex]?.id);
	// Files saved from the editor here: the page's list catches up on its own, the preview at once.
	const [savedFiles, setSavedFiles] = useState<ReadonlyMap<string, FileDto>>(new Map());
	const index = shownIndexOf(files, currentId);
	const listed = files[index] ?? null;
	const file = listed === null ? null : (savedFiles.get(listed.id) ?? listed);
	const kind = file === null ? 'none' : previewKindOf(file.name);
	const fileNames = files.map((candidate) => candidate.name);

	function show(target: FileDto): void {
		setCurrentId(target.id);
		onShow(target.id);
	}

	function keepSaved(saved: FileDto): void {
		if (listed !== null) {
			setSavedFiles((current) => new Map(current).set(listed.id, saved));
		}
	}

	return {
		index,
		listedId: listed?.id ?? null,
		file,
		kind,
		isEditable: isEditableFile(file, kind),
		nextImageIndex: nextImageIndexOf(fileNames, index),
		neighbour: neighbourOf(files, index),
		show,
		keepSaved,
	};
}

function shownIndexOf(files: ReadonlyArray<FileDto>, currentId: NodeId | undefined): number {
	return Math.max(
		0,
		files.findIndex((candidate) => candidate.id === currentId),
	);
}

function neighbourOf(files: ReadonlyArray<FileDto>, index: number): FileDto | null {
	return files[index + 1] ?? files[index - 1] ?? null;
}

function isEditableFile(file: FileDto | null, kind: PreviewKind | 'none'): boolean {
	return file !== null && EDITABLE_KINDS.has(kind) && file.sizeBytes <= TEXT_PREVIEW_MAX_BYTES;
}
