import type { NodeId } from '@archeion/shared';

// Within this long of a counted opening, opening the album again is the same visit: the page asks
// for fresh links before the signed ones run out, and those requests are not new visits.
export const ALBUM_VISIT_QUIET_MS = 30 * 60 * 1000;

/**
 * The album's cover, only while it is among the files the album shows: one that went to the trash
 * leaves with the other trashed files, and the album shows no cover.
 */
export function visibleCoverOf(coverId: NodeId | null, files: ReadonlyArray<{ readonly id: NodeId }>): NodeId | null {
	const isShown = files.some((file) => file.id === coverId);

	return isShown ? coverId : null;
}
