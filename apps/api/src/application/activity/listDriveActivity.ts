import { ACTIVITY_KIND_EVENTS, type ActivityKind, type UserId } from '@archeion/shared';

import { readPage, type LocatedPage, type PageRequest } from '../shared/locatedPage';
import { decodeActivityCursor, encodeActivityCursor } from './activityCursor';
import type { ActivityEntry, ActivityReads, ActivitySortKey } from './activityReads';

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
		const eventKinds = input.kind === undefined ? null : ACTIVITY_KIND_EVENTS[input.kind];
		const request: PageRequest<ActivityEntry, ActivitySortKey> = {
			cursor: input.cursor,
			limit: input.limit,
			decode: decodeActivityCursor,
			fetch: (after, limit) => views.listActivity({ ownerId: input.ownerId, after, limit, eventKinds }),
			cursorOf: (last) => encodeActivityCursor(last.sortKey),
		};

		return readPage(request);
	};
}
