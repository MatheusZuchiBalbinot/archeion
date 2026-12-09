import type { LocatedEntry } from './located';

export type Page<TEntry> = {
	readonly items: ReadonlyArray<TEntry>;
	readonly nextCursor: string | null;
};

export type LocatedPage<TEntry = LocatedEntry<unknown>> = Page<TEntry>;

export type PageRequest<TEntry, TKey> = {
	readonly cursor: string | null;
	readonly limit: number;
	readonly decode: (cursor: string) => TKey;
	// From the start when the key is null.
	readonly fetch: (after: TKey | null, limit: number) => Promise<ReadonlyArray<TEntry>>;
	readonly cursorOf: (last: TEntry) => string;
};

/** Reads one entry more than the page holds: the extra one says whether another page exists, without a count query. */
export async function readPage<TEntry, TKey>(request: PageRequest<TEntry, TKey>): Promise<Page<TEntry>> {
	const after = request.cursor === null ? null : request.decode(request.cursor);
	const entries = await request.fetch(after, request.limit + 1);
	const items = entries.slice(0, request.limit);
	const lastEntry = items.at(-1);
	const hasNextPage = entries.length > request.limit && lastEntry !== undefined;

	return { items, nextCursor: hasNextPage ? request.cursorOf(lastEntry) : null };
}
