import type { LocatedEntry } from './located';

export type Page<TEntry> = {
	readonly items: ReadonlyArray<TEntry>;
	readonly nextCursor: string | null;
};

export type LocatedPage<TEntry = LocatedEntry<unknown>> = Page<TEntry>;

/**
 * Cuts a page out of `limit + 1` entries, read that way on purpose: the extra one only says
 * whether another page exists, without a count query. The cursor is the last item's.
 */
export function cutPage<TEntry>(entries: ReadonlyArray<TEntry>, limit: number, cursorOf: (last: TEntry) => string): Page<TEntry> {
	const items = entries.slice(0, limit);
	const lastEntry = items.at(-1);
	const hasNextPage = entries.length > limit && lastEntry !== undefined;

	return { items, nextCursor: hasNextPage ? cursorOf(lastEntry) : null };
}

export function toLocatedPage<TEntry extends LocatedEntry<unknown>>(
	entries: ReadonlyArray<TEntry>,
	limit: number,
	encode: (sortKey: TEntry['sortKey']) => string,
): LocatedPage<TEntry> {
	return cutPage(entries, limit, (last) => encode(last.sortKey));
}
