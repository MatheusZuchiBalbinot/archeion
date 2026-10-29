import { MAX_ITEMS_PER_USER, USER_QUOTA_BYTES, type UserId } from '@archeion/shared';

export type AccountCounters = {
	// Ready files and uploads still pending: what the quota is checked against.
	readonly usedBytes: number;
	readonly itemCount: number;
};

export type ContentTypeUsage = {
	readonly contentType: string;
	readonly bytes: number;
	readonly files: number;
};

export type AccountUsage = AccountCounters & {
	readonly quotaBytes: number;
	readonly itemLimit: number;
	readonly byContentType: ReadonlyArray<ContentTypeUsage>;
};

export type UsageReader = {
	readonly readCounters: (ownerId: UserId) => Promise<AccountCounters>;
	// Ready files, the trash included, largest share first.
	readonly readContentTypes: (ownerId: UserId) => Promise<ReadonlyArray<ContentTypeUsage>>;
};

export type GetUsage = (ownerId: UserId) => Promise<AccountUsage>;

export function buildGetUsage(reader: UsageReader): GetUsage {
	return async function getUsage(ownerId: UserId): Promise<AccountUsage> {
		const [counters, byContentType] = await Promise.all([reader.readCounters(ownerId), reader.readContentTypes(ownerId)]);

		return { ...counters, byContentType, quotaBytes: USER_QUOTA_BYTES, itemLimit: MAX_ITEMS_PER_USER };
	};
}
