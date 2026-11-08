import { MAX_AI_REQUESTS_PER_DAY, MAX_ITEMS_PER_USER, USER_QUOTA_BYTES, type UserId } from '@archeion/shared';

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

// The space that can be freed: the trash, and the earlier versions of files.
export type SpaceApart = {
	readonly trashBytes: number;
	readonly trashFiles: number;
	readonly versionBytes: number;
};

export type AccountUsage = AccountCounters &
	SpaceApart & {
		readonly quotaBytes: number;
		readonly itemLimit: number;
		readonly byContentType: ReadonlyArray<ContentTypeUsage>;
		readonly aiRequestsToday: number;
		readonly aiRequestsPerDay: number;
	};

export type UsageReader = {
	readonly readCounters: (ownerId: UserId) => Promise<AccountCounters>;
	// Ready files outside the trash, largest share first.
	readonly readContentTypes: (ownerId: UserId) => Promise<ReadonlyArray<ContentTypeUsage>>;
	readonly readSpaceApart: (ownerId: UserId) => Promise<SpaceApart>;
	readonly readAiRequestsToday: (ownerId: UserId) => Promise<number>;
};

export type GetUsage = (ownerId: UserId) => Promise<AccountUsage>;

export function buildGetUsage(reader: UsageReader): GetUsage {
	return async function getUsage(ownerId: UserId): Promise<AccountUsage> {
		const [counters, byContentType, apart, aiRequestsToday] = await Promise.all([
			reader.readCounters(ownerId),
			reader.readContentTypes(ownerId),
			reader.readSpaceApart(ownerId),
			reader.readAiRequestsToday(ownerId),
		]);
		const limits = { quotaBytes: USER_QUOTA_BYTES, itemLimit: MAX_ITEMS_PER_USER, aiRequestsPerDay: MAX_AI_REQUESTS_PER_DAY };

		return { ...counters, byContentType, ...apart, aiRequestsToday, ...limits };
	};
}
