import type { LocatedEntry } from './located';

export type Page<TEntry> = {
	readonly items: ReadonlyArray<TEntry>;
	readonly nextCursor: string | null;
};

export type LocatedPage<TEntry = LocatedEntry<unknown>> = Page<TEntry>;

export type PageRequest<TEntry, TKey> = {
	// What the client sent back from the previous page, if any.
	readonly cursor: string | undefined;
	readonly limit: number;
	readonly decode: (cursor: string) => TKey;
	// Reads up to `limit` entries after the key, or from the start when it is null.
	readonly fetch: (after: TKey | null, limit: number) => Promise<ReadonlyArray<TEntry>>;
	readonly cursorOf: (last: TEntry) => string;
};

/**
 * One page of a keyset listing. It reads one entry more than the page holds, on purpose: the extra
 * one only says whether another page exists, without a count query. The cursor is the last item's.
 */
export async function readPage<TEntry, TKey>(request: PageRequest<TEntry, TKey>): Promise<Page<TEntry>> {
	const after = request.cursor === undefined ? null : request.decode(request.cursor);
	const entries = await request.fetch(after, request.limit + 1);
	const items = entries.slice(0, request.limit);
	const lastEntry = items.at(-1);
	const hasNextPage = entries.length > request.limit && lastEntry !== undefined;

	return { items, nextCursor: hasNextPage ? request.cursorOf(lastEntry) : null };
}
