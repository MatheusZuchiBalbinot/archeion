import { MAX_FOLDER_COPY_ITEMS, MAX_ITEMS_PER_USER, USER_QUOTA_BYTES } from '@archeion/shared';

// As an upload is.
export type CopySettings = {
	readonly itemLimit: number;
	readonly quotaBytes: number;
	readonly maxFolderItems: number;
	readonly pendingExpiresInSeconds: number;
};

// By then the worker stopped for good.
const COPY_EXPIRES_IN_SECONDS = 24 * 60 * 60;

export const COPY_SETTINGS: CopySettings = {
	itemLimit: MAX_ITEMS_PER_USER,
	quotaBytes: USER_QUOTA_BYTES,
	maxFolderItems: MAX_FOLDER_COPY_ITEMS,
	pendingExpiresInSeconds: COPY_EXPIRES_IN_SECONDS,
};

// A copy in storage takes seconds at most.
export const COPY_RECLAIM_AFTER_SECONDS = 5 * 60;

// Its worker stopped each time: taking it once more would stop the next worker too.
export const MAX_COPY_ATTEMPTS = 5;
