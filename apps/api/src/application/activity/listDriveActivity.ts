import { eventKindsOf, type ActivityFilter, type NodeId, type UserId } from '@archeion/shared';

import { ACTIVITY_SCOPE } from '../../constants/archeion';
import { readPage, type LocatedPage } from '../shared/locatedPage';
import { decodeActivityCursor, encodeActivityCursor } from './activityCursor';
import type { ActivityEntry, ActivityReads, ActivityScope } from './activityReads';

export type ListDriveActivityInput = {
	readonly ownerId: UserId;
	readonly cursor: string | null;
	readonly limit: number;
	// Every event without it.
	readonly kind: ActivityFilter | undefined;
	// Everything under it included.
	readonly folderId: NodeId | undefined;
	readonly nodeId: NodeId | undefined;
};

export type ListDriveActivity = (input: ListDriveActivityInput) => Promise<LocatedPage<ActivityEntry>>;

export function buildListDriveActivity(views: ActivityReads): ListDriveActivity {
	return async function listDriveActivity(input: ListDriveActivityInput): Promise<LocatedPage<ActivityEntry>> {
		const eventKinds = input.kind === undefined ? null : eventKindsOf(input.kind);
		const scope = scopeOf(input);

		return readPage({
			cursor: input.cursor,
			limit: input.limit,
			decode: decodeActivityCursor,
			fetch: (after, limit) => views.listActivity({ ownerId: input.ownerId, after, limit, eventKinds, scope }),
			cursorOf: (last) => encodeActivityCursor(last.sortKey),
		});
	};
}

// Someone else's folder or item finds nothing: the reads keep to the owner's items.
function scopeOf({ folderId, nodeId }: ListDriveActivityInput): ActivityScope {
	if (folderId !== undefined) {
		return { kind: ACTIVITY_SCOPE.folder, folderId };
	}

	if (nodeId !== undefined) {
		return { kind: ACTIVITY_SCOPE.item, nodeId };
	}

	return { kind: ACTIVITY_SCOPE.all };
}
