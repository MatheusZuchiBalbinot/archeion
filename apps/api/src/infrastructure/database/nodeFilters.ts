import { and, eq, gte, inArray, lt, sql, type SQL } from 'drizzle-orm';

import { FILE_CATEGORY, IMAGE_TYPE_PREFIX, ITEM_TYPE, mediaTypesOf, SIZE_RANGES, type ItemType, type SizeRange } from '@archeion/shared';

import { nodes } from './schema';

// Escapes LIKE's wildcards, so "50%" or "a_b" finds those characters as typed.
const LIKE_SPECIAL_CHARACTERS = /[\\%_]/g;
const WORD_SEPARATOR = /\s+/;

/**
 * Items whose name holds every word of the text, apart and in any order, ignoring case: the search
 * and a folder's filter alike. The database folds the case, as it does for `name_key`; JavaScript's
 * lowercase differs for some letters.
 */
export function nameContains(text: string): SQL {
	const words = [...new Set(text.split(WORD_SEPARATOR).filter(Boolean))];
	const [first = text, ...others] = words;

	// One `like` per word, each served by the trigram index on `(owner_id, search_key)`.
	return and(holdsFragment(first), ...others.map(holdsFragment)) ?? holdsFragment(text);
}

/**
 * Folders, or files of one kind by their checked content type.
 */
export function itemTypeIs(type: ItemType): SQL | undefined {
	if (type === ITEM_TYPE.folder) {
		return eq(nodes.kind, 'folder');
	}

	const mediaType = sql`split_part(${nodes.contentType}, ';', 1)`;

	if (type === FILE_CATEGORY.image) {
		return and(eq(nodes.kind, 'file'), sql`${mediaType} like ${`${IMAGE_TYPE_PREFIX}%`}`);
	}

	return and(eq(nodes.kind, 'file'), inArray(mediaType, [...mediaTypesOf(type)]));
}

/**
 * Files within one of the size ranges; a folder has no size and never matches.
 */
export function sizeIn(range: SizeRange): SQL | undefined {
	const { from, upTo } = SIZE_RANGES[range];

	return and(eq(nodes.kind, 'file'), gte(nodes.sizeBytes, from), upTo === null ? undefined : lt(nodes.sizeBytes, upTo));
}

// Folded as `search_key` is: neither case nor accents count.
function holdsFragment(fragment: string): SQL {
	const pattern = `%${fragment.replace(LIKE_SPECIAL_CHARACTERS, '\\$&')}%`;

	return sql`${nodes.searchKey} like archeion_unaccent(lower(${pattern}))`;
}
