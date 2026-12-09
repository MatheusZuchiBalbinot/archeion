// What a list should point out: the item the person just came back from, closed or sent. The
// candidates go from the nearest to the farthest (a folder, then the folders above it), so a list
// that holds one of them points out the first it has.
export type SpotlightMark = {
	readonly candidateIds: ReadonlyArray<string>;
	readonly markedAt: number;
	// Left behind by a folder page as the person went away from it, rather than pointed at on
	// purpose: it only counts if they went back up its path.
	readonly isLeftBehind: boolean;
};

// Long enough for a list to load or refresh after the mark; short enough that an unrelated page
// opened later does not light something up.
export const SPOTLIGHT_MARK_TTL_MS = 10_000;

/**
 * The first candidate the list holds, while the mark is fresh; null when there is nothing to point out.
 */
export function spotlightTargetOf(
	mark: SpotlightMark | null,
	listedIds: ReadonlySet<string>,
	now: number,
): string | null {
	if (mark === null) {
		return null;
	}

	const isStale = now - mark.markedAt > SPOTLIGHT_MARK_TTL_MS;

	if (isStale) {
		return null;
	}

	return mark.candidateIds.find((id) => listedIds.has(id)) ?? null;
}
