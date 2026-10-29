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

// By the content type the API stored, for what is counted on the server (the space used by type).
const CATEGORY_BY_CONTENT_TYPE: ReadonlyMap<string, FileCategory> = new Map<string, FileCategory>([
	['application/pdf', 'document'],
	['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'document'],
	['text/plain', 'document'],
	['text/markdown', 'document'],
	['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'spreadsheet'],
	['text/csv', 'spreadsheet'],
	['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'presentation'],
	['application/zip', 'archive'],
]);

const IMAGE_TYPE_PREFIX = 'image/';

/**
 * What kind of file a content type is, ignoring parameters such as `; charset=utf-8`.
 */
export function fileCategoryOfContentType(contentType: string): FileCategory {
	const mediaType = (contentType.split(';')[0] ?? '').trim().toLowerCase();

	if (mediaType.startsWith(IMAGE_TYPE_PREFIX)) {
		return 'image';
	}

	return CATEGORY_BY_CONTENT_TYPE.get(mediaType) ?? 'other';
}
