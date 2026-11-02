import { ACTIVITY_KIND_EVENTS, type ActivityKind, type UserId } from '@archeion/shared';

import { toLocatedPage, type LocatedPage } from '../shared/locatedPage';
import { decodeActivityCursor, encodeActivityCursor } from './activityCursor';
import type { ActivityEntry, ActivityReads } from './activityReads';

export type ListDriveActivityInput = {
	readonly ownerId: UserId;
	readonly cursor: string | undefined;
	readonly limit: number;
	// Only the events of one kind; every event without it.
	readonly kind: ActivityKind | undefined;
};

export type ListDriveActivity = (input: ListDriveActivityInput) => Promise<LocatedPage<ActivityEntry>>;

export function buildListDriveActivity(views: ActivityReads): ListDriveActivity {
	return async function listDriveActivity(input: ListDriveActivityInput): Promise<LocatedPage<ActivityEntry>> {
		const after = input.cursor === undefined ? null : decodeActivityCursor(input.cursor);
		const eventKinds = input.kind === undefined ? null : ACTIVITY_KIND_EVENTS[input.kind];
		const entries = await views.listActivity({ ownerId: input.ownerId, after, limit: input.limit + 1, eventKinds });

		return toLocatedPage(entries, input.limit, encodeActivityCursor);
	};
}
