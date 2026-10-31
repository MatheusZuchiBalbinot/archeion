import type { LocatedEntry } from './nodeViews';

export type LocatedPage<TEntry = LocatedEntry<unknown>> = {
	readonly items: ReadonlyArray<TEntry>;
	readonly nextCursor: string | null;
};

/**
 * Cuts a page out of `limit + 1` entries: the extra one only says whether another page exists,
 * without a count query.
 */
export function toLocatedPage<TEntry extends LocatedEntry<unknown>>(
	entries: ReadonlyArray<TEntry>,
	limit: number,
	encode: (sortKey: TEntry['sortKey']) => string,
): LocatedPage<TEntry> {
	const items = entries.slice(0, limit);
	const lastEntry = items.at(-1);
	const hasNextPage = entries.length > limit && lastEntry !== undefined;

	return { items, nextCursor: hasNextPage ? encode(lastEntry.sortKey) : null };
}
