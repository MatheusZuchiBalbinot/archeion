// The sidebar's sections that fold away; the library, the views of the files, always shows.
export const COLLAPSIBLE_NAV_SECTIONS = ['collections', 'tools'] as const;

// How many entries a long list of the sidebar shows before "Show all": a shelf, not the whole list.
export const NAV_COLLECTIONS_SHOWN = 5;
export const TREE_FOLDERS_SHOWN = 8;

export type NavSectionKey = (typeof COLLAPSIBLE_NAV_SECTIONS)[number];

export type ShelfInput<TEntry> = {
	readonly entries: ReadonlyArray<TEntry>;
	readonly limit: number;
	// The entries on the way to the page open now: they stay in sight however far down they are.
	readonly keptIds: ReadonlySet<string>;
	readonly isShowingAll: boolean;
};

type ShelfEntry = {
	readonly id: string;
};

/**
 * The sections kept folded, from what the browser stored: anything that is not a list of their
 * names is read as none, since what is stored is the person's to edit.
 */
export function parseCollapsedSections(stored: string | null): ReadonlySet<NavSectionKey> {
	const parsed = parseJsonOrNull(stored);

	if (!Array.isArray(parsed)) {
		return new Set();
	}

	return new Set(COLLAPSIBLE_NAV_SECTIONS.filter((key) => parsed.includes(key)));
}

/**
 * What a folded section still lists: the page open now, if it is one of its own, so the sidebar
 * always shows where the person is; an open section lists everything.
 */
export function entriesShown<TEntry>(
	entries: ReadonlyArray<TEntry>,
	isCollapsed: boolean,
	isCurrent: (entry: TEntry) => boolean,
): ReadonlyArray<TEntry> {
	return isCollapsed ? entries.filter(isCurrent) : entries;
}

/**
 * What a long list of the sidebar shows: all of it when asked, or the first few and the entries kept
 * in sight, in the list's own order.
 */
export function shelfOf<TEntry extends ShelfEntry>({ entries, limit, keptIds, isShowingAll }: ShelfInput<TEntry>): ReadonlyArray<TEntry> {
	if (isShowingAll) {
		return entries;
	}

	return entries.filter((entry, index) => index < limit || keptIds.has(entry.id));
}

function parseJsonOrNull(stored: string | null): unknown {
	if (stored === null) {
		return null;
	}

	try {
		return JSON.parse(stored);
	} catch {
		// Not JSON: read as nothing folded.
		return null;
	}
}
