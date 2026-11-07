import { EXPIRING_SOON_DAYS, MS_PER_DAY, type SharedSummary, type UserId } from '@archeion/shared';

import type { Clock } from '../shared/clock';
import type { DriveViews } from './driveViews';

export type SummarizeShared = (ownerId: UserId) => Promise<SharedSummary>;

export type SummarizeSharedDependencies = {
	readonly views: DriveViews;
	readonly clock: Clock;
};

export function buildSummarizeShared({ views, clock }: SummarizeSharedDependencies): SummarizeShared {
	return function summarizeShared(ownerId: UserId): Promise<SharedSummary> {
		const soon = new Date(clock().getTime() + EXPIRING_SOON_DAYS * MS_PER_DAY);

		return views.summarizeShared(ownerId, soon);
	};
}
