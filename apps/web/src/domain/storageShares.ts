import { fileCategoryOfContentType, type FileCategory, type UsageResponse } from '@archeion/shared';

export type CategoryShare = {
	readonly category: FileCategory;
	readonly bytes: number;
	readonly files: number;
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
