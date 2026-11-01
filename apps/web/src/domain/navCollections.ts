// The collections the sidebar shows before "Show all": a shelf, not the whole list.
export const NAV_COLLECTIONS_SHOWN = 5;

type NavCollection = {
	readonly id: string;
};

/**
 * The collections the sidebar lists: all of them when asked, or the first few, with the one open
 * now kept in sight however far down the list it is.
 */
export function navCollectionsShown<TCollection extends NavCollection>(
	collections: ReadonlyArray<TCollection>,
	currentId: string | null,
	isShowingAll: boolean,
): ReadonlyArray<TCollection> {
	if (isShowingAll) {
		return collections;
	}

	const first = collections.slice(0, NAV_COLLECTIONS_SHOWN);
	const current = collections.find((collection) => collection.id === currentId);
	const isCurrentHidden = current !== undefined && !first.includes(current);

	return isCurrentHidden ? [...first, current] : first;
}
