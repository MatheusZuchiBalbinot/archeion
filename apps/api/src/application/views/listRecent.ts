import type { UserId } from '@archeion/shared';

import { toLocatedPage, type LocatedPage } from '../shared/locatedPage';
import type { DriveViews } from './driveViews';
import { decodeTimeCursor, encodeTimeCursor } from './timeCursor';

export type ListRecentInput = {
	readonly ownerId: UserId;
	readonly cursor: string | undefined;
	readonly limit: number;
};

export type ListRecent = (input: ListRecentInput) => Promise<LocatedPage>;

export function buildListRecent(views: DriveViews): ListRecent {
	return async function listRecent(input: ListRecentInput): Promise<LocatedPage> {
		const after = input.cursor === undefined ? null : decodeTimeCursor(input.cursor);
		const entries = await views.listRecentFiles({ ownerId: input.ownerId, after, limit: input.limit + 1 });

		return toLocatedPage(entries, input.limit, encodeTimeCursor);
	};
}
