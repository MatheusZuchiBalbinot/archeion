import { fileExtensionOf } from '@archeion/shared';

export type FileCategory = 'image' | 'document' | 'spreadsheet' | 'presentation' | 'archive' | 'other';

// By extension, as the API accepts files (`fileTypes.ts` in shared). A Map, so a name like
// `x.constructor` finds nothing.
const CATEGORY_BY_EXTENSION: ReadonlyMap<string, FileCategory> = new Map<string, FileCategory>([
	['png', 'image'],
	['jpg', 'image'],
	['jpeg', 'image'],
	['gif', 'image'],
	['webp', 'image'],
	['pdf', 'document'],
	['docx', 'document'],
	['txt', 'document'],
	['md', 'document'],
	['xlsx', 'spreadsheet'],
	['csv', 'spreadsheet'],
	['pptx', 'presentation'],
	['zip', 'archive'],
]);

/**
 * What kind of file a name looks like, for picking its icon.
 */
export function fileCategoryOf(name: string): FileCategory {
	const extension = fileExtensionOf(name);

	if (extension === null) {
		return 'other';
	}

	return CATEGORY_BY_EXTENSION.get(extension) ?? 'other';
}
