import { EXPIRING_SOON_DAYS, type SharedSummary, type UserId } from '@archeion/shared';

import type { NodeViews } from './nodeViews';

export type SummarizeShared = (ownerId: UserId) => Promise<SharedSummary>;

const DAY_MS = 86_400_000;

export function buildSummarizeShared(views: NodeViews): SummarizeShared {
	return function summarizeShared(ownerId: UserId): Promise<SharedSummary> {
		const soon = new Date(Date.now() + EXPIRING_SOON_DAYS * DAY_MS);

		return views.summarizeShared(ownerId, soon);
	};
}
