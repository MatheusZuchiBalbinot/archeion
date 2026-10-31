import { z } from 'zod';

import { fileExtensionOf } from './fileTypes';

export type FileCategory = z.infer<typeof fileCategorySchema>;

// The kinds of file people tell apart: by icon, in the space used, and as a search filter.
export const fileCategorySchema = z.enum(['image', 'document', 'spreadsheet', 'presentation', 'archive', 'other']);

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

export const IMAGE_TYPE_PREFIX = 'image/';

export type ItemType = z.infer<typeof itemTypeSchema>;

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

/**
 * The media types (without parameters) of a category, for filtering by what the API stored.
 * Images are matched by their prefix instead, so they are not listed here.
 */
export function mediaTypesOf(category: FileCategory): ReadonlyArray<string> {
	return Array.from(CATEGORY_BY_CONTENT_TYPE).flatMap(([mediaType, candidate]) => (candidate === category ? [mediaType] : []));
}

// What a list can be narrowed to: folders, or files of one kind. The search and a folder's
// listing filter by the same values.
export const itemTypeSchema = z.enum(['folder', 'image', 'document', 'spreadsheet', 'presentation', 'archive']);
