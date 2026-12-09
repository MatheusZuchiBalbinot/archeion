import { z } from 'zod';

import { FILE_CATEGORY, fileCategorySchema, fileTypeOf, storedFileTypes, type FileCategory } from './fileTypes';
import { literalsOf } from './literals';

/** For picking its icon. */
export function fileCategoryOf(name: string): FileCategory {
	return fileTypeOf(name)?.category ?? 'other';
}

// For what the server counts, the space used by type. Images are told by their prefix instead.
const CATEGORY_BY_CONTENT_TYPE: ReadonlyMap<string, FileCategory> = new Map(
	Array.from(storedFileTypes(), ([contentType, type]) => [mediaTypeOf(contentType), type.category] as const).filter(
		([, category]) => category !== FILE_CATEGORY.image,
	),
);

export const IMAGE_TYPE_PREFIX = 'image/';

export type ItemType = z.infer<typeof itemTypeSchema>;

/** Ignoring parameters such as `; charset=utf-8`. */
export function fileCategoryOfContentType(contentType: string): FileCategory {
	const mediaType = mediaTypeOf(contentType);

	if (mediaType.startsWith(IMAGE_TYPE_PREFIX)) {
		return 'image';
	}

	return CATEGORY_BY_CONTENT_TYPE.get(mediaType) ?? 'other';
}

/** Images are matched by their prefix instead, so they are not listed. */
export function mediaTypesOf(category: FileCategory): ReadonlyArray<string> {
	return Array.from(CATEGORY_BY_CONTENT_TYPE).flatMap(([mediaType, candidate]) =>
		candidate === category ? [mediaType] : [],
	);
}

// Every category but the catch-all.
export const namedCategorySchema = fileCategorySchema.exclude(['other']);

// The search and a folder's listing filter by the same values.
export const itemTypeSchema = z.enum(['folder', ...namedCategorySchema.options]);

export const ITEM_TYPE = literalsOf(itemTypeSchema.options);

function mediaTypeOf(contentType: string): string {
	return (contentType.split(';')[0] ?? '').trim().toLowerCase();
}
