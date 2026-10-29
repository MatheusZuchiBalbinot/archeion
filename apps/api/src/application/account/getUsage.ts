import { MAX_ITEMS_PER_USER, USER_QUOTA_BYTES, type UserId } from '@archeion/shared';

export type AccountCounters = {
	// Ready files and uploads still pending: what the quota is checked against.
	readonly usedBytes: number;
	readonly itemCount: number;
};

export type AccountUsage = AccountCounters & {
	readonly quotaBytes: number;
	readonly itemLimit: number;
};

export type UsageReader = {
	readonly readCounters: (ownerId: UserId) => Promise<AccountCounters>;
};

export type GetUsage = (ownerId: UserId) => Promise<AccountUsage>;

export function buildGetUsage(reader: UsageReader): GetUsage {
	return async function getUsage(ownerId: UserId): Promise<AccountUsage> {
		const counters = await reader.readCounters(ownerId);

		return { ...counters, quotaBytes: USER_QUOTA_BYTES, itemLimit: MAX_ITEMS_PER_USER };
	};
}
