import type { NodeId } from '@archeion/shared';

// The page asks for fresh links before the signed ones run out, and those requests are not new visits.
export const ALBUM_VISIT_QUIET_MS = 30 * 60 * 1000;

/** One that went to the trash leaves with the other trashed files, and the album shows no cover. */
export function visibleCoverOf(coverId: NodeId | null, files: ReadonlyArray<{ readonly id: NodeId }>): NodeId | null {
	const isShown = files.some((file) => file.id === coverId);

	return isShown ? coverId : null;
}
