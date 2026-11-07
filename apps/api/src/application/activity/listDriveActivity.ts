import { eventKindsOf, type ActivityFilter, type NodeId, type UserId } from '@archeion/shared';

import { ACTIVITY_SCOPE } from '../../constants/archeion';
import { readPage, type LocatedPage, type PageRequest } from '../shared/locatedPage';
import { decodeActivityCursor, encodeActivityCursor } from './activityCursor';
import type { ActivityEntry, ActivityReads, ActivityScope, ActivitySortKey } from './activityReads';

export type ListDriveActivityInput = {
	readonly ownerId: UserId;
	readonly cursor: string | undefined;
	readonly limit: number;
	// Only the events of a group, or of one kind; every event without it.
	readonly kind: ActivityFilter | undefined;
	// Only inside this folder, everything under it included.
	readonly folderId: NodeId | undefined;
	// Only about this item.
	readonly nodeId: NodeId | undefined;
};

export type ListDriveActivity = (input: ListDriveActivityInput) => Promise<LocatedPage<ActivityEntry>>;

export function buildListDriveActivity(views: ActivityReads): ListDriveActivity {
	return async function listDriveActivity(input: ListDriveActivityInput): Promise<LocatedPage<ActivityEntry>> {
		const eventKinds = input.kind === undefined ? null : eventKindsOf(input.kind);
		const scope = scopeOf(input);
		const request: PageRequest<ActivityEntry, ActivitySortKey> = {
			cursor: input.cursor,
			limit: input.limit,
			decode: decodeActivityCursor,
			fetch: (after, limit) => views.listActivity({ ownerId: input.ownerId, after, limit, eventKinds, scope }),
			cursorOf: (last) => encodeActivityCursor(last.sortKey),
		};

		return readPage(request);
	};
}

// A folder or an item someone else owns finds nothing: the reads keep to the owner's items.
function scopeOf({ folderId, nodeId }: ListDriveActivityInput): ActivityScope {
	if (folderId !== undefined) {
		return { kind: ACTIVITY_SCOPE.folder, folderId };
	}

	if (nodeId !== undefined) {
		return { kind: ACTIVITY_SCOPE.item, nodeId };
	}

	return { kind: ACTIVITY_SCOPE.all };
}
