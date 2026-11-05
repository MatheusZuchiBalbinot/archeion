import { EXPIRING_SOON_DAYS, MS_PER_DAY, type SharedSummary, type UserId } from '@archeion/shared';

import type { DriveViews } from './driveViews';

export type SummarizeShared = (ownerId: UserId) => Promise<SharedSummary>;

export function buildSummarizeShared(views: DriveViews): SummarizeShared {
	return function summarizeShared(ownerId: UserId): Promise<SharedSummary> {
		const soon = new Date(Date.now() + EXPIRING_SOON_DAYS * MS_PER_DAY);

		return views.summarizeShared(ownerId, soon);
	};
}
