import { MAX_FOLDER_COPY_ITEMS, MAX_ITEMS_PER_USER, USER_QUOTA_BYTES } from '@archeion/shared';

// What a copy is held to, as an upload is: the item slots and bytes of the account, the most items one
// folder's copy takes, and how long a pending copy waits before it is released.
export type CopySettings = {
	readonly itemLimit: number;
	readonly quotaBytes: number;
	readonly maxFolderItems: number;
	readonly pendingExpiresInSeconds: number;
};

// A pending copy is released, slot and bytes, past a day: by then the worker stopped for good.
const COPY_EXPIRES_IN_SECONDS = 24 * 60 * 60;

export const COPY_SETTINGS: CopySettings = {
	itemLimit: MAX_ITEMS_PER_USER,
	quotaBytes: USER_QUOTA_BYTES,
	maxFolderItems: MAX_FOLDER_COPY_ITEMS,
	pendingExpiresInSeconds: COPY_EXPIRES_IN_SECONDS,
};

// A file claimed by a worker that stopped is taken again after this long: a copy in storage takes
// seconds at most.
export const COPY_RECLAIM_AFTER_SECONDS = 5 * 60;

// A file whose claim was abandoned this many times (its worker stopped each time) is given up:
// taking it once more would stop the next worker too.
export const MAX_COPY_ATTEMPTS = 5;
