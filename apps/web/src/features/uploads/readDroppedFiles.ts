import type { RelativeFile } from './domain/folderUploadPlan/folderUploadPlan';

/**
 * The files of a drop, with the folders they came in when folders were dropped. The entries must
 * be taken while the drop event runs (the browser empties them after), so this reads them first
 * and walks the folders afterwards.
 */
export function readDroppedFiles(dataTransfer: DataTransfer): Promise<ReadonlyArray<RelativeFile<File>>> {
	const entries = Array.from(dataTransfer.items ?? []).map((item) => item.webkitGetAsEntry?.() ?? null);
	const hasEntries = entries.some((entry) => entry !== null);

	// Without entries (an old browser, a test) there are only loose files.
	if (!hasEntries) {
		return Promise.resolve(Array.from(dataTransfer.files).map((file) => ({ file, relativePath: file.name })));
	}

	return walkEntries(entries.filter((entry): entry is FileSystemEntry => entry !== null));
}

async function walkEntries(entries: ReadonlyArray<FileSystemEntry>): Promise<ReadonlyArray<RelativeFile<File>>> {
	const files = await Promise.all(entries.map(walkEntry));

	return files.flat();
}

async function walkEntry(entry: FileSystemEntry): Promise<ReadonlyArray<RelativeFile<File>>> {
	if (isFileEntry(entry)) {
		const file = await new Promise<File>((resolve, reject) => entry.file(resolve, reject));

		// fullPath starts with "/": the folder dropped is the first segment.
		return [{ file, relativePath: entry.fullPath }];
	}

	if (isDirectoryEntry(entry)) {
		return walkEntries(await readAllEntries(entry));
	}

	return [];
}

// A directory reader hands its entries out in batches, until an empty one.
async function readAllEntries(directory: FileSystemDirectoryEntry): Promise<ReadonlyArray<FileSystemEntry>> {
	const reader = directory.createReader();
	const all: FileSystemEntry[] = [];
	let batch: ReadonlyArray<FileSystemEntry>;

	do {
		batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
		all.push(...batch);
	} while (batch.length > 0);

	return all;
}

function isFileEntry(entry: FileSystemEntry): entry is FileSystemFileEntry {
	return entry.isFile;
}

function isDirectoryEntry(entry: FileSystemEntry): entry is FileSystemDirectoryEntry {
	return entry.isDirectory;
}
