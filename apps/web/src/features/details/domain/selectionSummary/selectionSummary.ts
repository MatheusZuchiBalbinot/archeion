import { fileCategoryOf, NODE_KIND, type FileCategory, type NodeDto } from '@archeion/shared';

export type SelectionSummary = {
	readonly files: number;
	readonly folders: number;
	// The files' own bytes: what is inside a folder is not counted.
	readonly fileBytes: number;
	readonly starred: number;
	readonly lastModified: Date | null;
	// How many files of each kind, most first.
	readonly categories: ReadonlyArray<{ readonly category: FileCategory; readonly count: number }>;
};

/**
 * What a set of selected items amounts to, for the details panel while several are selected.
 */
export function summarizeSelection(nodes: ReadonlyArray<NodeDto>): SelectionSummary {
	const files = nodes.filter(isFile);
	const counts = new Map<FileCategory, number>();

	for (const file of files) {
		const category = fileCategoryOf(file.name);

		counts.set(category, (counts.get(category) ?? 0) + 1);
	}

	return {
		files: files.length,
		folders: nodes.length - files.length,
		fileBytes: files.reduce((total, file) => total + file.sizeBytes, 0),
		starred: nodes.filter((node) => node.isStarred).length,
		lastModified: latestOf(nodes.map((node) => new Date(node.updatedAt))),
		categories: Array.from(counts, ([category, count]) => ({ category, count })).toSorted((left, right) => right.count - left.count),
	};
}

function isFile(node: NodeDto): node is Extract<NodeDto, { kind: 'file' }> {
	return node.kind === NODE_KIND.file;
}

function latestOf(dates: ReadonlyArray<Date>): Date | null {
	if (dates.length === 0) {
		return null;
	}

	return new Date(Math.max(...dates.map((date) => date.getTime())));
}
