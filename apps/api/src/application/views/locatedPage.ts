import type { LocatedEntry } from './nodeViews';

export type LocatedPage = {
	readonly items: ReadonlyArray<LocatedEntry<unknown>>;
	readonly nextCursor: string | null;
};

/**
 * Cuts a page out of `limit + 1` entries: the extra one only says whether another page exists,
 * without a count query.
 */
export function toLocatedPage<TSortKey>(
	entries: ReadonlyArray<LocatedEntry<TSortKey>>,
	limit: number,
	encode: (sortKey: TSortKey) => string,
): LocatedPage {
	const items = entries.slice(0, limit);
	const lastEntry = items.at(-1);
	const hasNextPage = entries.length > limit && lastEntry !== undefined;

	return { items, nextCursor: hasNextPage ? encode(lastEntry.sortKey) : null };
}
