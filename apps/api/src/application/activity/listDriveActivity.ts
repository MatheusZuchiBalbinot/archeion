import type { UserId } from '@archeion/shared';

import { toLocatedPage, type LocatedPage } from '../views/locatedPage';
import type { ActivityEntry, NodeViews } from '../views/nodeViews';
import { decodeActivityCursor, encodeActivityCursor } from './activityCursor';

export type ListDriveActivityInput = {
	readonly ownerId: UserId;
	readonly cursor: string | undefined;
	readonly limit: number;
};

export type ListDriveActivity = (input: ListDriveActivityInput) => Promise<LocatedPage<ActivityEntry>>;

export function buildListDriveActivity(views: NodeViews): ListDriveActivity {
	return async function listDriveActivity(input: ListDriveActivityInput): Promise<LocatedPage<ActivityEntry>> {
		const after = input.cursor === undefined ? null : decodeActivityCursor(input.cursor);
		const entries = await views.listActivity({ ownerId: input.ownerId, after, limit: input.limit + 1 });

		return toLocatedPage(entries, input.limit, encodeActivityCursor);
	};
}
