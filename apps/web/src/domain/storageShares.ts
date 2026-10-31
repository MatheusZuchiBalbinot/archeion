import { fileCategoryOfContentType, type FileCategory, type LocatedNode, type UsageResponse } from '@archeion/shared';

export type CategoryShare = {
	readonly category: FileCategory;
	readonly bytes: number;
	readonly files: number;
};

type DuplicateGroup = {
	readonly items: ReadonlyArray<LocatedNode>;
};

/**
 * The bytes and files of each kind of file, largest first.
 */
export function sharesByCategory(usage: UsageResponse): ReadonlyArray<CategoryShare> {
	const totals = new Map<FileCategory, { bytes: number; files: number }>();

	for (const entry of usage.byContentType) {
		const category = fileCategoryOfContentType(entry.contentType);
		const current = totals.get(category) ?? { bytes: 0, files: 0 };

		totals.set(category, { bytes: current.bytes + entry.bytes, files: current.files + entry.files });
	}

	return Array.from(totals, ([category, total]) => ({ category, ...total })).toSorted((left, right) => right.bytes - left.bytes);
}

/**
 * What deleting the extra copies would free: in each group of likely copies, every file but one.
 */
export function reclaimableBytesOf(groups: ReadonlyArray<DuplicateGroup>): number {
	return groups.reduce((total, group) => total + extraCopiesBytes(group), 0);
}

/**
 * The bytes of the files listed; folders count nothing.
 */
export function totalBytesOf(items: ReadonlyArray<LocatedNode>): number {
	return items.reduce((total, item) => total + sizeOf(item), 0);
}

function extraCopiesBytes(group: DuplicateGroup): number {
	const sizes = group.items.map(sizeOf);
	const largest = Math.max(0, ...sizes);

	return sizes.reduce((total, size) => total + size, 0) - largest;
}

function sizeOf(item: LocatedNode): number {
	return item.node.kind === 'file' ? item.node.sizeBytes : 0;
}
