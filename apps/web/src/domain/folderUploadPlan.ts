// A file picked or dropped with the folders it came in: "Fotos/2024/praia.png".
export type RelativeFile<TFile> = {
	readonly file: TFile;
	readonly relativePath: string;
};

export type FolderUploadPlan<TFile> = {
	// Every folder to create, as its path of names, each one after its parent.
	readonly folders: ReadonlyArray<ReadonlyArray<string>>;
	// The files by the path of the folder they go to; the empty path is the destination itself.
	readonly filesByFolder: ReadonlyMap<string, ReadonlyArray<TFile>>;
};

const PATH_SEPARATOR = '/';

/**
 * What uploading a folder takes: the folders to create, parents first, and which files go into
 * each. Empty segments ("a//b", a leading "/") are ignored.
 */
export function planFolderUpload<TFile>(files: ReadonlyArray<RelativeFile<TFile>>): FolderUploadPlan<TFile> {
	const folderKeys = new Set<string>();
	const folders: Array<ReadonlyArray<string>> = [];
	const filesByFolder = new Map<string, TFile[]>();

	for (const { file, relativePath } of files) {
		const segments = relativePath.split(PATH_SEPARATOR).filter((segment) => segment !== '');
		const folderPath = segments.slice(0, -1);

		for (let depth = 1; depth <= folderPath.length; depth += 1) {
			const ancestor = folderPath.slice(0, depth);
			const key = folderKeyOf(ancestor);

			if (!folderKeys.has(key)) {
				folderKeys.add(key);
				folders.push(ancestor);
			}
		}

		const key = folderKeyOf(folderPath);

		filesByFolder.set(key, [...(filesByFolder.get(key) ?? []), file]);
	}

	return { folders, filesByFolder };
}

export function folderKeyOf(path: ReadonlyArray<string>): string {
	return path.join(PATH_SEPARATOR);
}
