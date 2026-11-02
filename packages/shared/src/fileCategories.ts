import { z } from 'zod';

import { fileTypeOf, storedFileTypes, type FileCategory } from './fileTypes';

/**
 * What kind of file a name looks like, for picking its icon.
 */
export function fileCategoryOf(name: string): FileCategory {
	return fileTypeOf(name)?.category ?? 'other';
}

// By the media type the API stored (without its parameters), for what is counted on the server, the
// space used by type. Images are told by their prefix instead.
const CATEGORY_BY_CONTENT_TYPE: ReadonlyMap<string, FileCategory> = new Map(
	Array.from(storedFileTypes(), ([contentType, type]) => [mediaTypeOf(contentType), type.category] as const).filter(
		([, category]) => category !== 'image',
	),
);

export const IMAGE_TYPE_PREFIX = 'image/';

export type ItemType = z.infer<typeof itemTypeSchema>;

/**
 * What kind of file a content type is, ignoring parameters such as `; charset=utf-8`.
 */
export function fileCategoryOfContentType(contentType: string): FileCategory {
	const mediaType = mediaTypeOf(contentType);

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

function mediaTypeOf(contentType: string): string {
	return (contentType.split(';')[0] ?? '').trim().toLowerCase();
}
