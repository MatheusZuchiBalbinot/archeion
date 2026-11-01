// The sidebar's sections that fold away; the library, the views of the files, always shows.
export const COLLAPSIBLE_NAV_SECTIONS = ['collections', 'tools'] as const;

export type NavSectionKey = (typeof COLLAPSIBLE_NAV_SECTIONS)[number];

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
