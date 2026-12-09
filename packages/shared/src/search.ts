import { z } from 'zod';

import { itemTypeSchema } from './fileCategories';
import { nodeIdSchema } from './ids';
import { literalsOf } from './literals';
import { pageQuerySchema } from './pagination';
import { locatedNodeSchema } from './views';

export type SearchType = z.infer<typeof searchTypeSchema>;

export type SearchScope = z.infer<typeof searchScopeSchema>;

export const MAX_SEARCH_LENGTH = 100;

export type SizeRange = z.infer<typeof sizeRangeSchema>;

// Sizes as people think of them: a document, a few photos, a video or an archive.
export const sizeRangeSchema = z.enum(['small', 'medium', 'large']);

// Bytes, from (inclusive) and up to (exclusive); null for no bound.
export const SIZE_RANGES: Readonly<Record<SizeRange, { readonly from: number; readonly upTo: number | null }>> = {
	small: { from: 0, upTo: 1_000_000 },
	medium: { from: 1_000_000, upTo: 10_000_000 },
	large: { from: 10_000_000, upTo: null },
};

export const searchTypeSchema = itemTypeSchema;

export const searchScopeSchema = z.enum(['everywhere', 'folder', 'shared', 'starred']);

export const SEARCH_SCOPE = literalsOf(searchScopeSchema.options);

const scopeFields = { scope: searchScopeSchema.optional(), folderId: nodeIdSchema.optional() };

// A search in a folder names it; no other scope takes one.
function isScopeComplete(query: {
	readonly scope?: SearchScope | undefined;
	readonly folderId?: string | undefined;
}): boolean {
	return (query.scope === SEARCH_SCOPE.folder) === (query.folderId !== undefined);
}

const SCOPE_MESSAGE = { message: 'A folder search names its folder, and only it' };

const narrowingFields = {
	type: searchTypeSchema.optional(),
	modifiedSince: z.iso.datetime().optional(),
	// Only files of this size (SIZE_RANGES); folders have none.
	size: sizeRangeSchema.optional(),
};

export const searchQuerySchema = pageQuerySchema
	.extend({ q: z.string().trim().min(1).max(MAX_SEARCH_LENGTH), ...narrowingFields, ...scopeFields })
	.refine(isScopeComplete, SCOPE_MESSAGE);

export type HighlightPart = z.infer<typeof highlightPartSchema>;

export type ContentMatchDto = z.infer<typeof contentMatchSchema>;

export type ContentSearchResult = z.infer<typeof contentSearchResultSchema>;

// A piece of a snippet: what matched, or the words around it. Drawn as elements, never as HTML.
const highlightPartSchema = z.object({ text: z.string(), isMatch: z.boolean() });

const searchTextSchema = z.string().trim().min(1).max(MAX_SEARCH_LENGTH);

export const contentSearchQuerySchema = z
	.object({ q: searchTextSchema, ...narrowingFields, ...scopeFields })
	.refine(isScopeComplete, SCOPE_MESSAGE);

// Names close to what was typed, for "did you mean": its own contract, though it reads the same text.
export const similarNamesQuerySchema = z.object({ q: searchTextSchema });

const contentMatchSchema = z.object({ item: locatedNodeSchema, snippet: z.array(highlightPartSchema) });

// The best matches only, a short list: refining the words beats paging through text matches.
export const contentSearchResultSchema = z.object({ items: z.array(contentMatchSchema) });

export type SimilarNames = z.infer<typeof similarNamesSchema>;

// Names close to the search without containing it (a typo, a missing accent), closest first: what
// the name search could not find.
export const similarNamesSchema = z.object({ items: z.array(locatedNodeSchema) });
